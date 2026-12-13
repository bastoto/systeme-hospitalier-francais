import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { closeTasks, createTask } from './tasks.ts';
import { addClinical, getEncounter } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';

/**
 * Specialist opinions (avis spécialisés) as tracked requests instead of phone calls.
 * Evidence: at GHICL Lille (2020 thesis) 87 % of ED opinions were requested by phone, with a median
 * wait of 54 min, and only 52.5 % were then written in the record by the specialist; 9 % of results
 * travelled by personal WhatsApp/SMS. Here the request is timestamped, reminded when overdue, answered
 * in the record (the answer becomes a clinical note, cited by the discharge letter), and grants the
 * specialist's unit access to the patient while the request is open (care relationship).
 */
export const OPINION_SLA_MIN: Record<string, number> = { immediat: 15, urgent: 60, programme: 24 * 60 };
const URGENCY_LABEL: Record<string, string> = { immediat: 'immédiat', urgent: 'urgent', programme: 'dans la journée' };

type Row = {
  id: string; encounter_id: string; patient_id: string; unit: string; urgency: string; question_enc: string; requested_by: string; requested_at: string;
  status: string; answered_by: string | null; answered_at: string | null; answer_enc: string | null; reminders: number;
};
const qaad = (id: string) => `opinion_requests|${id}|question`;
const aaad = (id: string) => `opinion_requests|${id}|answer`;

function view(r: Row) {
  const due = new Date(Date.parse(r.requested_at) + (OPINION_SLA_MIN[r.urgency] ?? 60) * 60_000).toISOString();
  const unit = get<{ name: string }>('SELECT name FROM units WHERE code = ?', r.unit);
  const who = (id: string | null) => (id ? get<{ display_name: string; unit: string | null }>('SELECT display_name, unit FROM users WHERE id = ?', id) : undefined);
  const p = getPatient(r.patient_id);
  return {
    id: r.id, encounterId: r.encounter_id, patientId: r.patient_id, patientName: p ? displayName(p.identity) : '?', unit: r.unit, unitName: unit?.name ?? r.unit,
    urgency: r.urgency, urgencyLabel: URGENCY_LABEL[r.urgency] ?? r.urgency, question: openJson<{ text: string }>(r.question_enc, qaad(r.id)).text,
    requestedBy: who(r.requested_by)?.display_name ?? '?', requestedAt: r.requested_at, due, late: r.status === 'demande' && Date.parse(due) < Date.now(),
    status: r.status, answeredBy: who(r.answered_by)?.display_name ?? null, answeredAt: r.answered_at,
    answer: r.answer_enc ? openJson<{ text: string }>(r.answer_enc, aaad(r.id)).text : null, reminders: r.reminders,
    waitedMin: Math.round(((r.answered_at ? Date.parse(r.answered_at) : Date.now()) - Date.parse(r.requested_at)) / 60000),
  };
}

export function requestOpinion(encId: string, unit: string, urgency: string, question: string, user: { id: string; display_name: string }) {
  const e = getEncounter(encId);
  if (!e) throw new Error('Séjour introuvable');
  if (!get('SELECT 1 FROM units WHERE code = ?', unit)) throw new Error('Unité inconnue');
  if (!OPINION_SLA_MIN[urgency]) throw new Error('Urgence inconnue');
  if (question.trim().length < 10) throw new Error('Formulez la question (10 caractères minimum)');
  const id = crypto.randomUUID();
  run('INSERT INTO opinion_requests(id, encounter_id, patient_id, unit, urgency, question_enc, requested_by, requested_at, status) VALUES (?,?,?,?,?,?,?,?,?)',
    id, encId, e.patientId, unit, urgency, sealJson({ text: question.trim() }, qaad(id)), user.id, now(), 'demande');
  const p = getPatient(e.patientId)!;
  createTask({
    kind: 'avis_demande', role: 'medecin', unit, priority: urgency === 'immediat' ? 'urgente' : urgency === 'urgent' ? 'haute' : 'normale',
    patientId: e.patientId, encounterId: encId, ref: id, by: user.id,
    title: `Avis ${URGENCY_LABEL[urgency]} demandé : ${displayName(p.identity)} (${e.unit})`,
    detail: `${user.display_name} : ${question.trim()}`,
  });
  return id;
}

export function answerOpinion(id: string, answer: string, user: { id: string; display_name: string; role: string; unit: string | null }) {
  const r = get<Row>('SELECT * FROM opinion_requests WHERE id = ?', id);
  if (!r) throw new Error('Demande introuvable');
  if (r.status !== 'demande') throw new Error('Demande déjà traitée');
  if (user.unit !== r.unit) throw new Error('Seule l\'unité sollicitée peut répondre');
  if (answer.trim().length < 5) throw new Error('Réponse trop courte');
  const t = now();
  run("UPDATE opinion_requests SET status = 'repondu', answered_by = ?, answered_at = ?, answer_enc = ? WHERE id = ?", user.id, t, sealJson({ text: answer.trim() }, aaad(id)), id);
  const unit = get<{ name: string }>('SELECT name FROM units WHERE code = ?', r.unit);
  // The answer lives in the record, signed by its author: it is no longer lost in a phone call.
  addClinical(r.patient_id, r.encounter_id, 'note', { title: `Avis ${unit?.name ?? r.unit}`, text: answer.trim() }, { id: user.id, role: `Médecin ${unit?.name ?? r.unit}` });
  closeTasks('avis_demande', id, user.id);
  closeTasks('avis_relance', id, user.id);
  const p = getPatient(r.patient_id);
  createTask({ kind: 'avis_recu', role: 'medecin', unit: getEncounter(r.encounter_id)?.unit ?? null, patientId: r.patient_id, encounterId: r.encounter_id, ref: id, by: user.id,
    title: `Avis ${unit?.name ?? r.unit} reçu : ${p ? displayName(p.identity) : ''}`, detail: answer.trim().slice(0, 240) });
}

export function cancelOpinion(id: string, user: { id: string }) {
  run("UPDATE opinion_requests SET status = 'annule', answered_at = ? WHERE id = ? AND status = 'demande'", now(), id);
  closeTasks('avis_demande', id, user.id);
  closeTasks('avis_relance', id, user.id);
}

export const opinionsForEncounter = (encId: string) => all<Row>('SELECT * FROM opinion_requests WHERE encounter_id = ? ORDER BY requested_at DESC', encId).map(view);
export const opinionsForUnit = (unit: string) => all<Row>("SELECT * FROM opinion_requests WHERE unit = ? AND (status = 'demande' OR answered_at > ?) ORDER BY requested_at DESC LIMIT 100", unit, new Date(Date.now() - 2 * 86_400_000).toISOString()).map(view);

/** An open request gives the requested unit access to the patient (care relationship). */
export function hasOpenOpinion(unit: string, patientId: string) {
  return Boolean(get("SELECT 1 FROM opinion_requests WHERE unit = ? AND patient_id = ? AND (status = 'demande' OR answered_at > ?)", unit, patientId, new Date(Date.now() - 86_400_000).toISOString()));
}

/** Overdue requests are reminded once per SLA period (the reminder counter is the evidence). */
export function sweepOpinions(actor = 'agent-avis') {
  for (const r of all<Row>("SELECT * FROM opinion_requests WHERE status = 'demande'")) {
    const v = view(r);
    if (!v.late) continue;
    const periods = Math.floor((Date.now() - Date.parse(r.requested_at)) / ((OPINION_SLA_MIN[r.urgency] ?? 60) * 60_000));
    if (periods > r.reminders) {
      run('UPDATE opinion_requests SET reminders = ? WHERE id = ?', periods, r.id);
      closeTasks('avis_relance', r.id, actor);
      createTask({
        kind: 'avis_relance', role: 'medecin', unit: r.unit, priority: 'urgente', patientId: r.patient_id, encounterId: r.encounter_id, ref: r.id, by: actor,
        title: `Relance n° ${periods} : avis ${v.urgencyLabel} attendu depuis ${v.waitedMin} min (${v.patientName})`, detail: v.question,
      });
    }
  }
}
