import { all, get, now, run } from '../db.ts';
import { closeTasks, createTask } from './tasks.ts';
import { getEncounter } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';

/**
 * Forecast discharge date (date de sortie prévisionnelle) and coded reasons for delay.
 * Evidence: PACA one-day survey (Oct. 2026): 7.9 % of medical-surgical days not justified, two thirds
 * for lack of a downstream solution; Loire-Atlantique 2023: 8 % of medicine days occupied by medically
 * fit patients (42 % waiting for help at home, 30 % for SMR); Grand Est 2019: 56 % of delays were
 * waits for exams, opinions or decisions. The reasons below follow those audits' categories.
 * No clinical prediction: the date is set by a doctor.
 */
export const DELAY_REASONS: Record<string, string> = {
  examen: 'Attente d\'examen ou de résultat',
  avis: 'Attente d\'avis spécialisé',
  decision: 'Attente de décision médicale',
  smr: 'Attente de place en SMR',
  ehpad: 'Attente de place en EHPAD / USLD',
  had: 'Attente d\'HAD / SSIAD',
  domicile: 'Attente d\'aides à domicile',
  transport: 'Attente de transport',
  famille: 'Attente de l\'entourage',
  protection: 'Mesure de protection / juge',
  social: 'Situation sociale (logement, droits)',
  autre: 'Autre',
};

type Row = { encounter_id: string; forecast_date: string | null; set_by: string | null; set_at: string | null; fit_at: string | null; fit_by: string | null; delay_reason: string | null; delay_detail: string | null; updated_at: string | null };

function ensure(encId: string) {
  run('INSERT INTO discharge_forecasts(encounter_id) VALUES (?) ON CONFLICT(encounter_id) DO NOTHING', encId);
}
function log(encId: string, kind: string, value: string | null, actor: string) {
  run('INSERT INTO discharge_forecast_events(encounter_id, kind, value, actor, at) VALUES (?,?,?,?,?)', encId, kind, value, actor, now());
}

export function setForecastDate(encId: string, date: string, actor: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Date invalide');
  const e = getEncounter(encId);
  if (!e || e.status === 'sorti') throw new Error('Séjour non actif');
  ensure(encId);
  run('UPDATE discharge_forecasts SET forecast_date = ?, set_by = ?, set_at = ?, updated_at = ? WHERE encounter_id = ?', date, actor, now(), now(), encId);
  log(encId, 'date', date, actor);
}

/** "Médicalement sortant": from this server timestamp, every further day needs a reason. */
export function markMedicallyFit(encId: string, actor: string, fit = true) {
  ensure(encId);
  run('UPDATE discharge_forecasts SET fit_at = ?, fit_by = ?, updated_at = ? WHERE encounter_id = ?', fit ? now() : null, fit ? actor : null, now(), encId);
  log(encId, fit ? 'sortant' : 'non_sortant', null, actor);
}

export function setDelayReason(encId: string, reason: string, detail: string | null, actor: string) {
  if (!DELAY_REASONS[reason]) throw new Error('Motif inconnu');
  ensure(encId);
  run('UPDATE discharge_forecasts SET delay_reason = ?, delay_detail = ?, updated_at = ? WHERE encounter_id = ?', reason, detail, now(), encId);
  log(encId, 'motif', reason, actor);
  closeTasks('sortie_retard', encId, actor);
}

const today = () => new Date().toISOString().slice(0, 10);

export function forecastFor(encId: string) {
  const r = get<Row>('SELECT * FROM discharge_forecasts WHERE encounter_id = ?', encId);
  const e = getEncounter(encId);
  if (!e) return null;
  const late = Boolean(r?.forecast_date && r.forecast_date < today() && e.status !== 'sorti');
  const avoidableDays = r?.fit_at && e.status !== 'sorti' ? Math.floor((Date.now() - Date.parse(r.fit_at)) / 86_400_000) : 0;
  return {
    forecastDate: r?.forecast_date ?? null, setAt: r?.set_at ?? null, fitAt: r?.fit_at ?? null,
    delayReason: r?.delay_reason ?? null, delayLabel: r?.delay_reason ? DELAY_REASONS[r.delay_reason] : null, delayDetail: r?.delay_detail ?? null,
    late, avoidableDays, needsReason: (late || avoidableDays >= 1) && !r?.delay_reason,
    history: all<{ kind: string; value: string | null; at: string }>('SELECT kind, value, at FROM discharge_forecast_events WHERE encounter_id = ? ORDER BY id DESC LIMIT 20', encId),
  };
}

/** Days spent by medically fit patients still in a bed, by reason (current stays). */
export function avoidableDaysByReason() {
  const rows = all<{ fit_at: string; delay_reason: string | null; unit: string }>(
    "SELECT f.fit_at, f.delay_reason, e.unit FROM discharge_forecasts f JOIN encounters e ON e.id = f.encounter_id WHERE f.fit_at IS NOT NULL AND e.status != 'sorti'");
  const out: Record<string, { reason: string; label: string; days: number; patients: number }> = {};
  for (const r of rows) {
    const key = r.delay_reason ?? 'non_renseigne';
    const days = Math.max(0, (Date.now() - Date.parse(r.fit_at)) / 86_400_000);
    out[key] ??= { reason: key, label: DELAY_REASONS[key] ?? 'Motif non renseigné', days: 0, patients: 0 };
    out[key].days += days;
    out[key].patients += 1;
  }
  return Object.values(out).map((x) => ({ ...x, days: Math.round(x.days * 10) / 10 })).sort((a, b) => b.days - a.days);
}

/** Overdue forecasts or fit patients still in a bed without a reason raise a task for the unit. */
export function sweepDischarges(actor = 'agent-sorties') {
  const rows = all<{ encounter_id: string }>("SELECT f.encounter_id FROM discharge_forecasts f JOIN encounters e ON e.id = f.encounter_id WHERE e.status != 'sorti'");
  for (const { encounter_id } of rows) {
    const f = forecastFor(encounter_id);
    const e = getEncounter(encounter_id);
    if (!f || !e || !f.needsReason) continue;
    const p = getPatient(e.patientId);
    createTask({
      kind: 'sortie_retard', role: 'medecin', unit: e.unit, priority: 'haute', patientId: e.patientId, encounterId: e.id, ref: e.id, by: actor,
      title: `Sortie retardée sans motif : ${p ? displayName(p.identity) : ''}`,
      detail: f.fitAt ? `Médicalement sortant depuis ${f.avoidableDays} jour(s). Indiquez le motif d'attente.` : `Date de sortie prévue (${f.forecastDate}) dépassée. Indiquez le motif ou une nouvelle date.`,
    });
  }
}
