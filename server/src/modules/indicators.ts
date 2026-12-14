import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { sha256 } from '../crypto/envelope.ts';
import { getDocument } from './documents.ts';
import { getEncounter, listClinical } from './encounters.ts';
import { getPatient } from './identity.ts';
import { theatreIndicators } from './theatre.ts';
import { rpuExploitability } from './rpu.ts';
import { transportMetrics } from './transport.ts';
import { codingMonth } from './coding.ts';
import { parisDay, parisHour } from './time.ts';

/**
 * Indicator factory, first version.
 * Real process (2.17): about 80 % of IQSS indicators are measured by re-reading patient records, up to
 * 70 records per indicator; "plus de 200 demandes de reporting" a year; IGAS asks for automated collection
 * "quitte à… une perte d'information"; the Cour des comptes recommends producing them "à partir notamment
 * des bases médico-administratives". Here they are computed from timestamps and structured data the
 * platform already holds, and the quality manager signs a monthly report (sealed with its hash).
 * The letter criteria follow the spirit of the HAS "qualité de la lettre de liaison" indicator; the
 * exact list must be aligned with the current HAS specification sheet before any official return.
 */
export const LETTER_CRITERIA: Record<string, string> = {
  remise: 'Lettre validée au plus tard le jour de la sortie',
  destinataire: 'Médecin traitant destinataire identifié',
  motif: 'Motif d\'hospitalisation',
  synthese: 'Synthèse médicale du séjour',
  diagnostic: 'Diagnostic(s) structuré(s)',
  traitements: 'Traitement de sortie (ou absence) explicite',
  suites: 'Suites à donner / suivi',
  signature: 'Médecin signataire identifié',
};
export const REJECT_CAUSES: Record<string, string> = {
  droits: 'Droits AMO / AMC non à jour', identite: 'Identité ou NIR erroné', complementaire: 'Complémentaire non prise en charge (hors ROC)',
  codage: 'Codage ou pièce justificative manquante', doublon: 'Facture en double', autre: 'Autre',
};

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const median = (v: number[]) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
const p90 = (v: number[]) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(0.9 * s.length) - 1)]; };

/** Letter criteria for one discharged stay, computed from the record and the generated letter. */
export function letterCriteria(encId: string) {
  const e = getEncounter(encId)!;
  const p = getPatient(e.patientId)!;
  const letter = get<{ id: string; status: string; validated_at: string | null; validated_by: string | null }>("SELECT id, status, validated_at, validated_by FROM documents WHERE encounter_id = ? AND template = 'lettre_liaison' ORDER BY created_at DESC LIMIT 1", encId);
  const doc = letter ? getDocument(letter.id) : null;
  const items = listClinical(e.patientId, encId);
  const ok: Record<string, boolean> = {
    remise: Boolean(letter?.validated_at && e.dischargedAt && parisDay(letter.validated_at) <= parisDay(e.dischargedAt)),
    destinataire: Boolean(p.identity.gp?.name),
    motif: Boolean(e.data.reason?.trim()),
    synthese: Boolean(doc?.content.synthesis?.paragraphs.length),
    diagnostic: items.some((i) => i.kind === 'diagnostic'),
    traitements: Boolean(letter),
    suites: Boolean(e.data.dischargePlan?.followUp || doc?.content.synthesis?.followUp.length),
    signature: Boolean(letter?.validated_by),
  };
  return ok;
}

export function computeIndicators(days = 30) {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const discharged = all<{ id: string; discharged_at: string; kind: string }>("SELECT id, discharged_at, kind FROM encounters WHERE status = 'sorti' AND discharged_at > ? AND (kind = 'hospitalisation' OR unit != 'URG')", since);

  // Discharge letters.
  const perStay = discharged.map((d) => letterCriteria(d.id));
  const criteria = Object.entries(LETTER_CRITERIA).map(([key, label]) => ({ key, label, rate: pct(perStay.filter((s) => s[key]).length, perStay.length) }));
  const score = perStay.length ? Math.round((perStay.reduce((t, s) => t + Object.values(s).filter(Boolean).length / Object.keys(LETTER_CRITERIA).length, 0) / perStay.length) * 100) : null;

  // Flow.
  const activeHosp = all<{ id: string }>("SELECT id FROM encounters WHERE status != 'sorti' AND kind = 'hospitalisation'");
  const withForecast = activeHosp.filter((e) => get('SELECT 1 FROM discharge_forecasts WHERE encounter_id = ? AND forecast_date IS NOT NULL', e.id)).length;
  const beforeNoon = discharged.filter((d) => parisHour(d.discharged_at) < 12).length;
  const installed = all<{ requested_at: string; closed_at: string }>("SELECT requested_at, closed_at FROM bed_requests WHERE status = 'installee' AND closed_at > ?", since)
    .map((r) => (Date.parse(r.closed_at) - Date.parse(r.requested_at)) / 60000);
  const fitDays = all<{ fit_at: string; discharged_at: string | null }>("SELECT f.fit_at, e.discharged_at FROM discharge_forecasts f JOIN encounters e ON e.id = f.encounter_id WHERE f.fit_at IS NOT NULL")
    .reduce((t, r) => t + Math.max(0, ((r.discharged_at ? Date.parse(r.discharged_at) : Date.now()) - Date.parse(r.fit_at)) / 86_400_000), 0);

  // ED.
  const opinions = all<{ requested_at: string; answered_at: string | null; answer_enc: string | null }>("SELECT requested_at, answered_at, answer_enc FROM opinion_requests WHERE requested_at > ? AND status != 'annulee'", since);
  const answered = opinions.filter((o) => o.answered_at);
  const owners = all<{ encounter_id: string; doctor_since: string | null; first_medical_at: string | null }>('SELECT encounter_id, doctor_since, first_medical_at FROM ed_tracking');

  // Billing.
  const inv = all<{ status: string; reject_cause: string | null; discharged_at: string; issued_at: string | null }>('SELECT status, reject_cause, discharged_at, issued_at FROM invoices WHERE discharged_at > ?', since);
  const issued = inv.filter((i) => i.issued_at);
  const rejected = inv.filter((i) => i.status === 'rejetee');
  const causes: Record<string, number> = {};
  for (const r of rejected) causes[r.reject_cause ?? 'autre'] = (causes[r.reject_cause ?? 'autre'] ?? 0) + 1;

  return {
    computedAt: now(), period: { days, from: parisDay(since), to: parisDay() },
    lettres: { stays: perStay.length, score, criteria, sameDayRate: criteria.find((c) => c.key === 'remise')!.rate },
    flux: {
      forecastCompleteness: pct(withForecast, activeHosp.length), activeStays: activeHosp.length,
      beforeNoonRate: pct(beforeNoon, discharged.length), discharges: discharged.length,
      decisionToBedMedianMin: median(installed) !== null ? Math.round(median(installed)!) : null, decisionToBedP90Min: p90(installed) !== null ? Math.round(p90(installed)!) : null, placements: installed.length,
      avoidableDays: Math.round(fitDays * 10) / 10,
    },
    urgences: {
      opinions: opinions.length, opinionMedianMin: median(answered.map((o) => (Date.parse(o.answered_at!) - Date.parse(o.requested_at)) / 60000)) !== null ? Math.round(median(answered.map((o) => (Date.parse(o.answered_at!) - Date.parse(o.requested_at)) / 60000))!) : null,
      opinionWrittenRate: pct(answered.filter((o) => o.answer_enc).length, answered.length),
      ownerRate: pct(owners.filter((o) => o.doctor_since).length, owners.length), rpu: rpuExploitability(days),
    },
    bloc: theatreIndicators(Math.min(days, 28)),
    transport: transportMetrics(days),
    facturation: {
      invoices: inv.length, rejectionRate: pct(rejected.length, issued.length), byCause: Object.entries(causes).map(([cause, n]) => ({ cause, label: REJECT_CAUSES[cause] ?? cause, n })).sort((a, b) => b.n - a.n),
      billingDelayMedianDays: median(issued.map((i) => (Date.parse(i.issued_at!) - Date.parse(i.discharged_at)) / 86_400_000)) !== null ? Math.round(median(issued.map((i) => (Date.parse(i.issued_at!) - Date.parse(i.discharged_at)) / 86_400_000))! * 10) / 10 : null,
      billingDelayTarget: 30, pending: inv.filter((i) => !i.issued_at).length,
    },
    codage: codingMonth(),
  };
}

/** The quality manager signs the month's report: content frozen with its SHA-256 hash. */
export function signReport(user: { id: string; display_name: string }) {
  const data = computeIndicators(30);
  const period = parisDay().slice(0, 7);
  const json = JSON.stringify(data);
  const id = crypto.randomUUID();
  run('INSERT INTO indicator_reports(id, period, data, hash, signed_by, signed_at) VALUES (?,?,?,?,?,?)', id, period, json, sha256(json), user.display_name, now());
  return id;
}
export const listReports = () => all<{ id: string; period: string; hash: string; signed_by: string; signed_at: string }>('SELECT id, period, hash, signed_by, signed_at FROM indicator_reports ORDER BY signed_at DESC');
export function getReport(id: string) {
  const r = get<{ id: string; period: string; data: string; hash: string; signed_by: string; signed_at: string }>('SELECT * FROM indicator_reports WHERE id = ?', id);
  return r ? { ...r, data: JSON.parse(r.data), integrity: sha256(r.data) === r.hash } : null;
}
