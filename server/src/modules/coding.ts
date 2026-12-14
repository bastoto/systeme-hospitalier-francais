import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { getEncounter, listClinical } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';
import { createTask } from './tasks.ts';
import { DIAGNOSES } from './rpu.ts';
import { parisDay } from './time.ts';

/**
 * Coding readiness (DIM).
 * Real process (2.14): each stay produces a discharge summary (RSS) that "doit être conforme au contenu
 * du dossier médical"; medical-information technicians pre-code, the DIM controls, the monthly
 * transmission to e-PMSI triggers payment. Evidence: Le Havre pre-codes with a "CRH/CRO absent" flag and
 * an external control found 32.6 % of 700 stays with a financially significant error; Carcassonne had
 * 664 stays uncoded at month end (€2.5 M); 80 % of stays coded in the first month against a 95 % norm.
 * Here each stay shows what blocks coding (missing discharge or operative report, no structured
 * diagnosis), the clinicians get a task for what only they can write, and the DIM codes against an
 * evidence-linked record: every code must cite the item of the record it rests on (T2A controls).
 * No code is proposed by AI (the ATIH public algorithm is expected from 2027).
 */
export const ACTS: { code: string; label: string }[] = [
  { code: 'NEKA020', label: 'Remplacement de l\'articulation coxofémorale par prothèse totale' },
  { code: 'MDCA003', label: 'Ostéosynthèse de fracture de l\'extrémité distale du radius' },
  { code: 'NFMC003', label: 'Méniscectomie sous arthroscopie' },
  { code: 'DDQH009', label: 'Coronarographie' },
  { code: 'HHFA016', label: 'Appendicectomie par cœlioscopie' },
];
type Code = { code: string; label: string; sources: string[] };
type Coded = { dp: Code; das: Code[]; acts: Code[] };
type Evidence = { id: string; kind: string; label: string; at: string };
const aad = (id: string) => `coding|${id}|data`;

/** Stays that produce a PMSI summary: any stay that went through a hospital unit. */
const codable = (encId: string) => Boolean(get("SELECT 1 FROM encounters WHERE id = ? AND (kind = 'hospitalisation' OR unit != 'URG')", encId));

export function evidenceFor(encId: string) {
  const e = getEncounter(encId)!;
  const items = listClinical(e.patientId, encId).filter((i) => i.encounterId === encId);
  const ev: Evidence[] = [];
  for (const i of items.filter((x) => ['diagnostic', 'resultat', 'note'].includes(x.kind))) ev.push({ id: i.id, kind: i.kind, label: i.kind === 'diagnostic' ? String(i.data.label) : i.kind === 'resultat' ? `${i.data.label} : ${i.data.value}` : String(i.data.title ?? 'Note'), at: i.createdAt });
  for (const d of all<{ id: string; template: string; title: string; status: string; created_at: string }>("SELECT id, template, title, status, created_at FROM documents WHERE encounter_id = ? AND template IN ('lettre_liaison')", encId)) ev.push({ id: d.id, kind: 'document', label: `${d.title} (${d.status})`, at: d.created_at });
  const until = e.dischargedAt ?? now();
  for (const c of all<{ id: string; status: string; out_room_at: string | null; report_signed_at: string | null }>("SELECT id, status, out_room_at, report_signed_at FROM theatre_cases WHERE patient_id = ? AND status = 'realisee' AND out_room_at BETWEEN ? AND ?", e.patientId, e.arrivalAt, until)) {
    ev.push({ id: c.id, kind: 'intervention', label: `Intervention réalisée le ${new Date(c.out_room_at!).toLocaleDateString('fr-FR')}${c.report_signed_at ? ' (CRO signé)' : ' (CRO non signé)'}`, at: c.out_room_at! });
  }
  return ev;
}

export function readinessFor(encId: string) {
  const e = getEncounter(encId);
  if (!e || !codable(encId)) return null;
  const items = listClinical(e.patientId, encId).filter((i) => i.encounterId === encId);
  const letter = get<{ id: string; status: string }>("SELECT id, status FROM documents WHERE encounter_id = ? AND template = 'lettre_liaison' ORDER BY created_at DESC LIMIT 1", encId);
  const until = e.dischargedAt ?? now();
  const ops = all<{ id: string; report_signed_at: string | null }>("SELECT id, report_signed_at FROM theatre_cases WHERE patient_id = ? AND status = 'realisee' AND out_room_at BETWEEN ? AND ?", e.patientId, e.arrivalAt, until);
  const rums = all<{ kind: string; from_unit: string | null; to_unit: string | null; at: string }>('SELECT kind, from_unit, to_unit, at FROM movements WHERE encounter_id = ? ORDER BY id', encId);
  const checks = [
    { key: 'diagnostic', label: 'Diagnostic structuré dans le dossier', ok: items.some((i) => i.kind === 'diagnostic'), owner: 'medecin' },
    { key: 'crh', label: 'Lettre de liaison / compte rendu d\'hospitalisation validé', ok: Boolean(letter && letter.status !== 'brouillon'), owner: 'medecin' },
    ...ops.map((o) => ({ key: `cro:${o.id}`, label: 'Compte rendu opératoire signé', ok: Boolean(o.report_signed_at), owner: 'medecin' })),
  ];
  const row = get<{ status: string; data_enc: string | null; coded_by: string | null; coded_at: string | null }>('SELECT * FROM coding WHERE encounter_id = ?', encId);
  const status = row?.status === 'code' ? 'code' : e.status !== 'sorti' ? 'en_cours' : checks.every((c) => c.ok) ? 'pret' : 'incomplet';
  const p = getPatient(e.patientId)!;
  return {
    encounterId: encId, patientName: displayName(p.identity), ipp: p.ipp, unit: e.unit, reason: e.data.reason, arrivalAt: e.arrivalAt, dischargedAt: e.dischargedAt,
    status, checks, missing: checks.filter((c) => !c.ok).map((c) => c.label),
    units: rums.filter((m) => m.to_unit).map((m) => ({ unit: m.to_unit!, from: m.at })),
    coded: row?.data_enc ? openJson<Coded>(row.data_enc, aad(encId)) : null, codedAt: row?.coded_at ?? null,
  };
}

/** The DIM codes; each code must point to evidence in the record (no unexplained upcoding). */
export function codeStay(encId: string, x: { dp: Code; das?: Code[]; acts?: Code[] }, user: { id: string; role: string }) {
  const r = readinessFor(encId);
  if (!r) throw new Error('Séjour non codable');
  if (r.status === 'en_cours') throw new Error('Séjour en cours : codage après la sortie');
  if (r.status === 'code') throw new Error('Séjour déjà codé');
  const ev = new Set(evidenceFor(encId).map((x) => x.id));
  const all_ = [x.dp, ...(x.das ?? []), ...(x.acts ?? [])];
  if (!x.dp?.code) throw new Error('Diagnostic principal obligatoire');
  for (const c of all_) {
    const known = DIAGNOSES.some((d) => d.code === c.code) || ACTS.some((a) => a.code === c.code);
    if (!known) throw new Error(`Code inconnu : ${c.code}`);
    if (!c.sources?.length || !c.sources.every((s) => ev.has(s))) throw new Error(`Le code ${c.code} doit être relié à au moins une preuve du dossier (contrôle T2A)`);
  }
  const data: Coded = { dp: x.dp, das: x.das ?? [], acts: x.acts ?? [] };
  run('INSERT INTO coding(encounter_id, status, data_enc, coded_by, coded_at) VALUES (?,?,?,?,?) ON CONFLICT(encounter_id) DO UPDATE SET status = excluded.status, data_enc = excluded.data_enc, coded_by = excluded.coded_by, coded_at = excluded.coded_at',
    encId, 'code', sealJson(data, aad(encId)), user.id, now());
}

/** Evidence-linked stay record exposed to the hospital's coding tool (IPP, never the name). */
export function stayRecord(encId: string) {
  const r = readinessFor(encId);
  if (!r) return null;
  const e = getEncounter(encId)!;
  const p = getPatient(e.patientId)!;
  return {
    ipp: p.ipp, sexe: p.identity.sex, naissance: p.identity.birthDate, entree: e.arrivalAt, sortie: e.dischargedAt, modeSortie: e.data.dischargePlan?.destination ?? null,
    rum: r.units, evidence: evidenceFor(encId), readiness: r.checks.map((c) => ({ check: c.label, ok: c.ok })), codage: r.coded,
  };
}

export function codingWorklist(days = 60) {
  const ids = all<{ id: string }>("SELECT id FROM encounters WHERE (kind = 'hospitalisation' OR unit != 'URG') AND (status != 'sorti' OR discharged_at > ?) ORDER BY COALESCE(discharged_at, arrival_at) DESC", new Date(Date.now() - days * 86_400_000).toISOString());
  return ids.map((x) => readinessFor(x.id)).filter((x): x is NonNullable<ReturnType<typeof readinessFor>> => Boolean(x));
}

/** Month-end view: stays discharged this month, coded, uncoded, exhaustiveness (95 % norm). */
export function codingMonth() {
  const month = parisDay().slice(0, 7);
  const rows = codingWorklist(62).filter((r) => r.dischargedAt && parisDay(r.dischargedAt).slice(0, 7) === month);
  const coded = rows.filter((r) => r.status === 'code').length;
  return { month, discharged: rows.length, coded, ready: rows.filter((r) => r.status === 'pret').length, blocked: rows.filter((r) => r.status === 'incomplet').length, exhaustiveness: rows.length ? Math.round((coded / rows.length) * 100) : null, norm: 95 };
}

/** Discharged stays blocked by a missing report: task to the unit's doctors (only they can write it). */
export function sweepCoding(actor = 'agent-dim') {
  for (const r of codingWorklist(30).filter((x) => x.status === 'incomplet')) {
    const e = getEncounter(r.encounterId)!;
    createTask({ kind: 'codage_bloque', role: 'medecin', unit: e.unit, priority: 'normale', patientId: e.patientId, encounterId: e.id, ref: e.id, by: actor,
      title: `Séjour non codable : ${r.patientName}`, detail: `Manque : ${r.missing.join(' ; ')}. Le DIM ne peut pas coder ni facturer ce séjour.` });
  }
}
