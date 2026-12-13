import { all, get, now, run } from '../db.ts';
import { sealJson } from '../crypto/envelope.ts';
import { closeTasks, createTask } from './tasks.ts';
import { getEncounter } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';

/**
 * Emergency department: every waiting patient has a named doctor and nurse, and two clocks.
 *  - First medical contact: target per FRENCH triage level (SFMU FRENCH scale).
 *  - Nurse re-evaluation: interval per level, set by the hospital's own protocol.
 * Evidence: at CH Hyères (IGAS 2024) no professional was identified as responsible for the waiting
 * patient, taking charge required a voluntary click, and the alarms triggered nothing.
 * The triage level is always entered by the nurse: no AI triage (medical-device rules).
 */
export const ED_PROTOCOL: Record<string, { firstContactMin: number; reevalMin: number }> = {
  '1': { firstContactMin: 0, reevalMin: 15 },
  '2': { firstContactMin: 20, reevalMin: 30 },
  '3A': { firstContactMin: 60, reevalMin: 60 },
  '3B': { firstContactMin: 60, reevalMin: 60 },
  '4': { firstContactMin: 120, reevalMin: 120 },
  '5': { firstContactMin: 240, reevalMin: 180 },
};

type Row = { encounter_id: string; doctor_id: string | null; doctor_since: string | null; nurse_id: string | null; nurse_since: string | null; first_medical_at: string | null; last_reeval_at: string | null };
const userName = (id: string | null) => (id ? get<{ display_name: string; role: string }>('SELECT display_name, role FROM users WHERE id = ?', id) : undefined);

function row(encId: string): Row {
  run('INSERT INTO ed_tracking(encounter_id) VALUES (?) ON CONFLICT(encounter_id) DO NOTHING', encId);
  return get<Row>('SELECT * FROM ed_tracking WHERE encounter_id = ?', encId)!;
}

/** ED doctor with the fewest patients currently owned: automatic owner at triage. */
function leastLoadedDoctor(unit: string): string | null {
  const doctors = all<{ id: string; n: number }>(
    `SELECT u.id, (SELECT COUNT(*) FROM ed_tracking t JOIN encounters e ON e.id = t.encounter_id WHERE t.doctor_id = u.id AND e.status != 'sorti') AS n
     FROM users u WHERE u.role = 'medecin' AND u.unit = ? AND u.active = 1 ORDER BY n, u.username`, unit);
  return doctors[0]?.id ?? null;
}

/** Called after triage: the triaging nurse becomes the nurse owner, a doctor is assigned automatically. */
export function onTriage(encId: string, nurseId: string, at = now()) {
  const r = row(encId);
  const e = getEncounter(encId);
  if (!r.nurse_id) run('UPDATE ed_tracking SET nurse_id = ?, nurse_since = ? WHERE encounter_id = ?', nurseId, at, encId);
  if (!r.doctor_id && e) {
    const doc = leastLoadedDoctor(e.unit);
    if (doc) run('UPDATE ed_tracking SET doctor_id = ?, doctor_since = ? WHERE encounter_id = ?', doc, at, encId);
  }
  if (!r.last_reeval_at) run('UPDATE ed_tracking SET last_reeval_at = ? WHERE encounter_id = ?', at, encId);
}

export function takeOwnership(encId: string, user: { id: string; role: string }) {
  row(encId);
  if (user.role === 'medecin') run('UPDATE ed_tracking SET doctor_id = ?, doctor_since = ? WHERE encounter_id = ?', user.id, now(), encId);
  else run('UPDATE ed_tracking SET nurse_id = ?, nurse_since = ? WHERE encounter_id = ?', user.id, now(), encId);
}

/** "Patient vu": first medical contact, timestamped by the server. */
export function markSeen(encId: string, user: { id: string; role: string }) {
  const r = row(encId);
  if (!r.first_medical_at) run('UPDATE ed_tracking SET first_medical_at = ? WHERE encounter_id = ?', now(), encId);
  if (!r.doctor_id) run('UPDATE ed_tracking SET doctor_id = ?, doctor_since = ? WHERE encounter_id = ?', user.id, now(), encId);
  closeTasks('ed_premier_contact', encId, user.id);
}

export function recordReevaluation(encId: string, user: { id: string; role: string }, data: Record<string, unknown>) {
  row(encId);
  const t = now();
  const r = run('INSERT INTO ed_reevaluations(encounter_id, at, by_id, by_role, data_enc) VALUES (?,?,?,?,?)', encId, t, user.id, user.role, 'pending');
  const id = Number(r.lastInsertRowid);
  run('UPDATE ed_reevaluations SET data_enc = ? WHERE id = ?', sealJson(data, `ed_reevaluations|${id}|data`), id);
  run('UPDATE ed_tracking SET last_reeval_at = ? WHERE encounter_id = ?', t, encId);
  for (const task of all<{ ref: string }>("SELECT ref FROM tasks WHERE kind = 'ed_reevaluation' AND status = 'a_faire' AND ref LIKE ?", `${encId}:%`)) closeTasks('ed_reevaluation', task.ref, user.id);
}

const addMin = (iso: string, min: number) => new Date(Date.parse(iso) + min * 60_000).toISOString();

export function trackingFor(encId: string) {
  const e = getEncounter(encId);
  if (!e || e.kind !== 'urgence') return null;
  const r = get<Row>('SELECT * FROM ed_tracking WHERE encounter_id = ?', encId);
  const level = e.triageLevel;
  const triagedAt = e.data.triage?.at ?? null;
  const proto = level ? ED_PROTOCOL[level] : undefined;
  const t = Date.now();
  const firstContactDue = triagedAt && proto ? addMin(triagedAt, proto.firstContactMin) : null;
  const reevalBase = r?.last_reeval_at ?? triagedAt;
  const nextReevalDue = reevalBase && proto && e.status !== 'sorti' ? addMin(reevalBase, proto.reevalMin) : null;
  const doctor = userName(r?.doctor_id ?? null), nurse = userName(r?.nurse_id ?? null);
  return {
    level, triagedAt,
    doctor: r?.doctor_id ? { id: r.doctor_id, name: doctor?.display_name ?? '?', since: r.doctor_since } : null,
    nurse: r?.nurse_id ? { id: r.nurse_id, name: nurse?.display_name ?? '?', since: r.nurse_since } : null,
    firstMedicalAt: r?.first_medical_at ?? null,
    firstContactDue,
    firstContactLate: Boolean(firstContactDue && !r?.first_medical_at && Date.parse(firstContactDue) < t),
    lastReevalAt: r?.last_reeval_at ?? null,
    nextReevalDue,
    reevalLate: Boolean(nextReevalDue && Date.parse(nextReevalDue) < t),
    reevaluations: all<{ id: number; at: string; by_role: string }>('SELECT id, at, by_role FROM ed_reevaluations WHERE encounter_id = ? ORDER BY id DESC LIMIT 20', encId),
  };
}

/** Raises escalation tasks for overdue ED patients. Idempotent: one open task per deadline. */
export function sweepEd(actor = 'agent-urgences') {
  const encs = all<{ id: string; patient_id: string; unit: string }>("SELECT id, patient_id, unit FROM encounters WHERE kind = 'urgence' AND status IN ('attente','en_cours')");
  for (const e of encs) {
    const tr = trackingFor(e.id);
    if (!tr || !tr.level) continue;
    const p = getPatient(e.patient_id);
    const name = p ? displayName(p.identity) : 'patient';
    if (tr.firstContactLate) {
      createTask({
        kind: 'ed_premier_contact', role: 'medecin', unit: e.unit, priority: 'urgente', patientId: e.patient_id, encounterId: e.id, ref: e.id, by: actor,
        title: `Tri ${tr.level} non vu : ${name} attend un médecin depuis le ${new Date(tr.triagedAt!).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`,
        detail: `Délai cible du protocole dépassé (${ED_PROTOCOL[tr.level].firstContactMin} min).${tr.doctor ? ` Médecin référent : ${tr.doctor.name}.` : ' Aucun médecin référent.'}`,
      });
    }
    if (tr.reevalLate && tr.nextReevalDue) {
      createTask({
        kind: 'ed_reevaluation', role: 'infirmier', unit: e.unit, priority: ['1', '2'].includes(tr.level) ? 'urgente' : 'haute', patientId: e.patient_id, encounterId: e.id,
        ref: `${e.id}:${tr.nextReevalDue}`, by: actor,
        title: `Réévaluation en retard : ${name} (tri ${tr.level})`,
        detail: `Prévue à ${new Date(tr.nextReevalDue).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.${tr.nurse ? ` Infirmier(ère) référent(e) : ${tr.nurse.name}.` : ''}`,
      });
    }
  }
}
