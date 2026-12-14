import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { displayName, getPatient } from './identity.ts';
import { closeTasks, createTask } from './tasks.ts';
import { sendExternal } from './national.ts';
import { config } from '../config.ts';
import { addDays, frDay, parisDay, parisISO, weekday } from './time.ts';

/**
 * Theatre programming, reprogramming and indicators.
 * Real process (2.3): programming request → slot booked by the secretariat → anaesthesia consultation →
 * loaned material checked at D-7 and D-2 (HAS checklist) → weekly programming staff → programme frozen →
 * D-1 order. Evidence (HAS SSP 2025): 215 reprogramming events, 198 avoidable — 57 device not available,
 * 28 treatment not stopped, 11 procedure label miscopied, 10 reprogramming forgotten; in one case the
 * software forced a new operation, the user changed only the date and the material was never ordered;
 * "le logiciel ne permet pas de mettre « en attente » un dossier". Carcassonne and Villeneuve-Saint-Georges
 * could not produce occupancy or overrun indicators.
 * Here: a request can be put on hold for a named result; reprogramming creates a new programming cloned
 * from the cancelled one (label and side copied verbatim) and re-triggers the material order, the
 * anticoagulant instruction, the anaesthesia re-validation and the patient's notification; a cancelled
 * operation not reprogrammed within 48 h raises a task; patients get D-3 and D-1 reminders with an
 * acknowledgement; indicators are computed from the room timestamps.
 */
export const ROOMS = ['Salle 1', 'Salle 2', 'Salle 3'];
export const SESSION = { start: 8, end: 18 };
export const SIDES: Record<string, string> = { droit: 'Droit', gauche: 'Gauche', bilateral: 'Bilatéral', sans_objet: 'Sans objet' };
export const CANCEL_REASONS: Record<string, string> = {
  materiel: 'Matériel ou dispositif non disponible', traitement: 'Traitement non arrêté (anticoagulant…)', patient: 'Patient malade / absent', bilan: 'Bilan ou résultat manquant',
  personnel: 'Personnel insuffisant', urgence: 'Salle prise par une urgence', depassement: 'Dépassement du programme', autre: 'Autre',
};
type Material = { label: string; loaned: boolean };
type Anticoag = { drug: string; stopDaysBefore: number; instruction: string } | null;
type Data = { procedure: string; side: string; material: Material[]; anticoag: Anticoag; waitingFor: string; notes: string };
type Row = {
  id: string; patient_id: string; encounter_id: string | null; data_enc: string; duration_min: number; ambulatory: number; surgeon_id: string; status: string; on_hold: number;
  room: string | null; planned_day: string | null; planned_start: string | null; anaesth_validated_at: string | null; anaesth_validated_by: string | null;
  material_ordered_at: string | null; material_d7_at: string | null; material_d2_at: string | null; cloned_from: string | null; cancel_reason: string | null; cancelled_at: string | null;
  created_at: string; created_by: string; in_room_at: string | null; incision_at: string | null; end_at: string | null; out_room_at: string | null; report_signed_at: string | null;
};
type Actor = { id: string; display_name: string };
const aad = (id: string) => `theatre_cases|${id}|data`;
const mad = (id: string) => `patient_messages|${id}|text`;
const dataOf = (r: Row) => openJson<Data>(r.data_enc, aad(r.id));
const nameOf = (id: string | null) => (id ? get<{ display_name: string }>('SELECT display_name FROM users WHERE id = ?', id)?.display_name ?? null : null);

export function requestCase(x: { patientId: string; encounterId?: string | null; procedure: string; side: string; durationMin: number; ambulatory?: boolean; material?: Material[]; anticoag?: Anticoag; notes?: string }, user: Actor) {
  if (!getPatient(x.patientId)) throw new Error('Patient introuvable');
  if (!x.procedure?.trim()) throw new Error('Intervention obligatoire');
  if (!SIDES[x.side]) throw new Error('Côté obligatoire (droit, gauche, bilatéral ou sans objet)');
  if (!(x.durationMin >= 15 && x.durationMin <= 600)) throw new Error('Durée prévue invalide');
  const id = crypto.randomUUID();
  const data: Data = { procedure: x.procedure.trim(), side: x.side, material: (x.material ?? []).filter((m) => m.label?.trim()), anticoag: x.anticoag?.drug ? x.anticoag : null, waitingFor: '', notes: x.notes ?? '' };
  run('INSERT INTO theatre_cases(id, patient_id, encounter_id, data_enc, duration_min, ambulatory, surgeon_id, status, created_at, created_by) VALUES (?,?,?,?,?,?,?,?,?,?)',
    id, x.patientId, x.encounterId ?? null, sealJson(data, aad(id)), x.durationMin, x.ambulatory ? 1 : 0, user.id, 'demande', now(), user.id);
  return id;
}

/** "En attente de résultat": an explicit state that blocks programming (missing in the HAS case). */
export function setHold(id: string, waitingFor: string | null) {
  const r = get<Row>('SELECT * FROM theatre_cases WHERE id = ?', id);
  if (!r || !['demande', 'programmee'].includes(r.status)) throw new Error('Intervention non modifiable');
  const d = dataOf(r);
  d.waitingFor = waitingFor?.trim() ?? '';
  run('UPDATE theatre_cases SET data_enc = ?, on_hold = ? WHERE id = ?', sealJson(d, aad(id)), d.waitingFor ? 1 : 0, id);
}

function scheduleMessages(r: Row, d: Data) {
  run("UPDATE patient_messages SET status = 'annule' WHERE case_id = ? AND status = 'planifie'", r.id);
  if (!r.planned_day) return;
  const date = frDay(r.planned_day);
  const arrival = r.planned_start ? new Date(Date.parse(r.planned_start) - 90 * 60000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }) : '—';
  const msgs: [string, string, string][] = [
    ['J-3', parisISO(addDays(r.planned_day, -3), 10), `${config.hospital.name} : intervention prévue le ${date}.${d.anticoag ? ` Votre traitement ${d.anticoag.drug} : ${d.anticoag.instruction}.` : ''} Répondez OK pour confirmer la lecture de ce message.`],
    ['J-1', parisISO(addDays(r.planned_day, -1), 10), `${config.hospital.name} : intervention demain ${date}, arrivée à ${arrival}. Respectez les consignes de jeûne et de traitement remises en consultation d'anesthésie. Répondez OK.`],
  ];
  for (const [kind, due, text] of msgs) {
    const id = crypto.randomUUID();
    run('INSERT INTO patient_messages(id, case_id, patient_id, kind, due_at, text_enc, status) VALUES (?,?,?,?,?,?,?)', id, r.id, r.patient_id, kind, due, sealJson(text, mad(id)), 'planifie');
  }
}

/** Tasks that every programming (first or re-programming) must trigger. */
function triggerPreparation(r: Row, d: Data, by: string, reprog: boolean) {
  const p = getPatient(r.patient_id)!;
  const who = `${displayName(p.identity)} — ${d.procedure} (${SIDES[d.side]})`;
  const when = r.planned_day ? frDay(r.planned_day) : '';
  const steps: string[] = [];
  if (d.material.some((m) => m.loaned)) {
    createTask({ kind: 'bloc_materiel', role: 'cadre', unit: 'BLOC', priority: 'haute', patientId: r.patient_id, ref: r.id, by,
      title: `${reprog ? 'Recommander' : 'Commander'} le matériel en prêt : ${who}`, detail: `Intervention le ${when}. Matériel : ${d.material.filter((m) => m.loaned).map((m) => m.label).join(', ')}. Vérifications J-7 et J-2 (check-list HAS).` });
    steps.push('commande du matériel en prêt');
  }
  createTask({ kind: 'bloc_anesthesie', role: 'medecin', unit: 'BLOC', priority: 'normale', patientId: r.patient_id, ref: r.id, by,
    title: `${reprog ? 'Revalider' : 'Valider'} le dossier d'anesthésie : ${who}`, detail: `Intervention le ${when}.${d.anticoag ? ` Anticoagulant : ${d.anticoag.drug}, arrêt ${d.anticoag.stopDaysBefore} j avant (le ${addDays(r.planned_day!, -d.anticoag.stopDaysBefore)}).` : ''}` });
  steps.push(reprog ? 'revalidation anesthésique' : 'validation anesthésique');
  if (d.anticoag) steps.push(`consigne d'arrêt de ${d.anticoag.drug} recalculée (le ${addDays(r.planned_day!, -d.anticoag.stopDaysBefore)})`);
  scheduleMessages(r, d);
  steps.push('rappels patient J-3 et J-1 programmés');
  return steps;
}

function slotFree(room: string, start: string, durationMin: number, exceptId?: string) {
  const end = Date.parse(start) + durationMin * 60000;
  const others = all<{ id: string; planned_start: string; duration_min: number }>("SELECT id, planned_start, duration_min FROM theatre_cases WHERE room = ? AND status = 'programmee' AND planned_start IS NOT NULL", room);
  return !others.some((o) => o.id !== exceptId && Date.parse(o.planned_start) < end && Date.parse(o.planned_start) + o.duration_min * 60000 > Date.parse(start));
}

export function programCase(id: string, x: { room: string; day: string; start: string }, user: Actor) {
  const r = get<Row>('SELECT * FROM theatre_cases WHERE id = ?', id);
  if (!r || r.status !== 'demande') throw new Error('Seule une demande peut être programmée');
  if (r.on_hold) throw new Error(`Dossier en attente : ${dataOf(r).waitingFor}. Levez l'attente avant de programmer.`);
  if (!ROOMS.includes(x.room)) throw new Error('Salle inconnue');
  const m = /^(\d{2}):(\d{2})$/.exec(x.start);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(x.day) || !m) throw new Error('Date ou heure invalide');
  const start = parisISO(x.day, Number(m[1]), Number(m[2]));
  if (!slotFree(x.room, start, r.duration_min)) throw new Error('Créneau déjà occupé dans cette salle');
  run("UPDATE theatre_cases SET status = 'programmee', room = ?, planned_day = ?, planned_start = ? WHERE id = ?", x.room, x.day, start, id);
  const updated = get<Row>('SELECT * FROM theatre_cases WHERE id = ?', id)!;
  return triggerPreparation(updated, dataOf(updated), user.id, false);
}

export function cancelCase(id: string, reason: string, user: Actor) {
  const r = get<Row>('SELECT * FROM theatre_cases WHERE id = ?', id);
  if (!r || !['demande', 'programmee'].includes(r.status)) throw new Error('Intervention non annulable');
  if (!CANCEL_REASONS[reason]) throw new Error('Motif d\'annulation obligatoire');
  run("UPDATE theatre_cases SET status = 'annulee', cancel_reason = ?, cancelled_at = ? WHERE id = ?", reason, now(), id);
  run("UPDATE patient_messages SET status = 'annule' WHERE case_id = ? AND status = 'planifie'", id);
  for (const k of ['bloc_materiel', 'bloc_anesthesie']) closeTasks(k, id, user.id);
  sendExternal('sms', `Intervention du ${r.planned_day ? frDay(r.planned_day) : '—'} annulée : le service vous recontacte pour une nouvelle date`, 'Patient (SMS)', id);
}

/**
 * Reprogramming = a NEW programming cloned from the cancelled one (never a date edit): procedure label
 * and side copied verbatim, material re-ordered, anaesthesia re-validated, anticoagulant instruction
 * recomputed for the new date, patient notified and new reminders scheduled.
 */
export function reprogramCase(id: string, x: { room: string; day: string; start: string; reason: string }, user: Actor) {
  const r = get<Row>('SELECT * FROM theatre_cases WHERE id = ?', id);
  if (!r || !['programmee', 'annulee'].includes(r.status)) throw new Error('Seule une intervention programmée ou annulée peut être reprogrammée');
  if (!CANCEL_REASONS[x.reason] && r.status !== 'annulee') throw new Error('Motif de reprogrammation obligatoire');
  if (get("SELECT 1 FROM theatre_cases WHERE cloned_from = ? AND status != 'annulee'", id)) throw new Error('Déjà reprogrammée');
  const m = /^(\d{2}):(\d{2})$/.exec(x.start);
  if (!ROOMS.includes(x.room) || !/^\d{4}-\d{2}-\d{2}$/.test(x.day) || !m) throw new Error('Salle, date ou heure invalide');
  const start = parisISO(x.day, Number(m[1]), Number(m[2]));
  if (!slotFree(x.room, start, r.duration_min, id)) throw new Error('Créneau déjà occupé dans cette salle');
  const d = dataOf(r);
  if (r.status === 'programmee') {
    run("UPDATE theatre_cases SET status = 'reprogrammee', cancel_reason = ?, cancelled_at = ? WHERE id = ?", x.reason, now(), id);
    run("UPDATE patient_messages SET status = 'annule' WHERE case_id = ? AND status = 'planifie'", id);
  } else run("UPDATE theatre_cases SET status = 'reprogrammee' WHERE id = ?", id);
  for (const k of ['bloc_materiel', 'bloc_anesthesie', 'bloc_reprogrammer']) closeTasks(k, id, user.id);
  const nid = crypto.randomUUID();
  run(`INSERT INTO theatre_cases(id, patient_id, encounter_id, data_enc, duration_min, ambulatory, surgeon_id, status, room, planned_day, planned_start, cloned_from, created_at, created_by)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, nid, r.patient_id, r.encounter_id, sealJson({ ...d, waitingFor: '' }, aad(nid)), r.duration_min, r.ambulatory, r.surgeon_id, 'programmee', x.room, x.day, start, id, now(), user.id);
  sendExternal('sms', `Votre intervention est reprogrammée le ${frDay(x.day)}. De nouvelles consignes vous seront envoyées.`, 'Patient (SMS)', nid);
  const steps = triggerPreparation(get<Row>('SELECT * FROM theatre_cases WHERE id = ?', nid)!, d, user.id, true);
  return { id: nid, steps: ['nouvelle programmation clonée (libellé et côté repris à l\'identique)', 'patient prévenu par SMS', ...steps] };
}

export function validateAnaesthesia(id: string, user: Actor) {
  const r = get<Row>('SELECT * FROM theatre_cases WHERE id = ?', id);
  if (!r || !['demande', 'programmee'].includes(r.status)) throw new Error('Intervention non active');
  run('UPDATE theatre_cases SET anaesth_validated_at = ?, anaesth_validated_by = ? WHERE id = ?', now(), user.id, id);
  closeTasks('bloc_anesthesie', id, user.id);
}

export function markMaterial(id: string, step: 'ordered' | 'd7' | 'd2', user: Actor) {
  const col = { ordered: 'material_ordered_at', d7: 'material_d7_at', d2: 'material_d2_at' }[step];
  if (!col) throw new Error('Étape inconnue');
  run(`UPDATE theatre_cases SET ${col} = ? WHERE id = ? AND status = 'programmee'`, now(), id);
  if (step === 'ordered') closeTasks('bloc_materiel', id, user.id);
}

const TIME_COLS: Record<string, string> = { in_room: 'in_room_at', incision: 'incision_at', end: 'end_at', out_room: 'out_room_at' };
export function recordTime(id: string, step: string) {
  const r = get<Row>('SELECT * FROM theatre_cases WHERE id = ?', id);
  if (!r || r.status !== 'programmee' || !TIME_COLS[step]) throw new Error('Horodatage impossible');
  run(`UPDATE theatre_cases SET ${TIME_COLS[step]} = COALESCE(${TIME_COLS[step]}, ?) WHERE id = ?`, now(), id);
  if (step === 'out_room') run("UPDATE theatre_cases SET status = 'realisee' WHERE id = ?", id);
}

export function signReport(id: string, user: Actor) {
  const r = get<Row>('SELECT * FROM theatre_cases WHERE id = ?', id);
  if (!r || r.status !== 'realisee') throw new Error('Compte rendu possible après l\'intervention');
  if (r.surgeon_id !== user.id) throw new Error('Le compte rendu opératoire est signé par l\'opérateur');
  run('UPDATE theatre_cases SET report_signed_at = ? WHERE id = ?', now(), id);
}

/** Patient's acknowledgement (reply "OK" or link in the SMS; simulated in the demo). */
export function acknowledgeMessage(msgId: string) {
  run("UPDATE patient_messages SET acknowledged_at = ?, status = 'lu' WHERE id = ? AND status = 'envoye'", now(), msgId);
}

/** Sends due reminders; unacknowledged D-1 reminders become a call task; forgotten reprogrammings too. */
export function sweepTheatre(actor = 'agent-bloc') {
  for (const m of all<{ id: string; case_id: string; patient_id: string; kind: string; text_enc: string }>("SELECT * FROM patient_messages WHERE status = 'planifie' AND due_at <= ?", now())) {
    run("UPDATE patient_messages SET status = 'envoye', sent_at = ? WHERE id = ?", now(), m.id);
    sendExternal('sms', `Rappel ${m.kind} : ${openJson<string>(m.text_enc, mad(m.id)).slice(0, 90)}…`, 'Patient (SMS)', m.case_id);
  }
  for (const m of all<{ id: string; case_id: string; patient_id: string; kind: string }>("SELECT * FROM patient_messages WHERE status = 'envoye' AND kind = 'J-1' AND sent_at < ?", new Date(Date.now() - 2 * 3_600_000).toISOString())) {
    const p = getPatient(m.patient_id);
    createTask({ kind: 'bloc_appel', role: 'infirmier', unit: 'CHIR', priority: 'haute', patientId: m.patient_id, ref: m.id, by: actor,
      title: `Rappel J-1 non lu : appeler ${p ? displayName(p.identity) : 'le patient'}`, detail: 'Vérifier le jeûne, l\'arrêt des traitements et l\'heure d\'arrivée.' });
  }
  for (const r of all<Row>("SELECT * FROM theatre_cases WHERE status = 'annulee' AND cancelled_at < ?", new Date(Date.now() - 48 * 3_600_000).toISOString())) {
    if (r.cancel_reason === 'patient' && dataOf(r).notes.includes('[définitif]')) continue;
    const p = getPatient(r.patient_id);
    createTask({ kind: 'bloc_reprogrammer', role: 'secretaire', unit: 'CHIR', priority: 'haute', patientId: r.patient_id, ref: r.id, by: actor,
      title: `Intervention annulée non reprogrammée : ${p ? displayName(p.identity) : ''}`, detail: `${dataOf(r).procedure} — annulée le ${new Date(r.cancelled_at!).toLocaleDateString('fr-FR')} (${CANCEL_REASONS[r.cancel_reason ?? ''] ?? r.cancel_reason}).` });
  }
}

export function readiness(r: Row) {
  const d = dataOf(r);
  const msgs = all<{ kind: string; status: string; acknowledged_at: string | null }>('SELECT kind, status, acknowledged_at FROM patient_messages WHERE case_id = ?', r.id);
  const loaned = d.material.some((m) => m.loaned);
  return [
    { key: 'attente', label: d.waitingFor ? `En attente : ${d.waitingFor}` : 'Aucun résultat attendu', ok: !r.on_hold },
    { key: 'anesthesie', label: 'Dossier d\'anesthésie validé', ok: Boolean(r.anaesth_validated_at) },
    ...(loaned ? [
      { key: 'materiel', label: 'Matériel en prêt commandé', ok: Boolean(r.material_ordered_at) },
      { key: 'j7', label: 'Vérification matériel J-7', ok: Boolean(r.material_d7_at) },
      { key: 'j2', label: 'Vérification matériel J-2', ok: Boolean(r.material_d2_at) },
    ] : []),
    { key: 'rappel_j3', label: 'Rappel J-3 lu par le patient', ok: msgs.some((m) => m.kind === 'J-3' && m.acknowledged_at) },
    { key: 'rappel_j1', label: 'Rappel J-1 lu par le patient', ok: msgs.some((m) => m.kind === 'J-1' && m.acknowledged_at) },
  ];
}

export function caseView(r: Row) {
  const p = getPatient(r.patient_id);
  const d = dataOf(r);
  return {
    id: r.id, patientId: r.patient_id, patientName: p ? displayName(p.identity) : '?', encounterId: r.encounter_id, ...d, sideLabel: SIDES[d.side],
    durationMin: r.duration_min, ambulatory: Boolean(r.ambulatory), surgeon: nameOf(r.surgeon_id), surgeonId: r.surgeon_id, status: r.status, onHold: Boolean(r.on_hold),
    room: r.room, plannedDay: r.planned_day, plannedStart: r.planned_start, clonedFrom: r.cloned_from, cancelReason: r.cancel_reason ? CANCEL_REASONS[r.cancel_reason] ?? r.cancel_reason : null, cancelledAt: r.cancelled_at,
    anaesthValidated: r.anaesth_validated_at ? { by: nameOf(r.anaesth_validated_by), at: r.anaesth_validated_at } : null,
    times: { inRoom: r.in_room_at, incision: r.incision_at, end: r.end_at, outRoom: r.out_room_at }, reportSignedAt: r.report_signed_at,
    readiness: ['demande', 'programmee'].includes(r.status) ? readiness(r) : [],
    messages: all<{ id: string; kind: string; due_at: string; status: string; sent_at: string | null; acknowledged_at: string | null; text_enc: string }>('SELECT * FROM patient_messages WHERE case_id = ? ORDER BY due_at', r.id)
      .map((m) => ({ id: m.id, kind: m.kind, dueAt: m.due_at, status: m.status, sentAt: m.sent_at, acknowledgedAt: m.acknowledged_at, text: openJson<string>(m.text_enc, mad(m.id)) })),
  };
}
export const getCase = (id: string) => { const r = get<Row>('SELECT * FROM theatre_cases WHERE id = ?', id); return r ? caseView(r) : null; };
export const programme = (from: string, days = 7) =>
  all<Row>("SELECT * FROM theatre_cases WHERE status IN ('programmee','realisee') AND planned_day >= ? AND planned_day < ? ORDER BY planned_start", from, addDays(from, days)).map(caseView);
export const requests = () => all<Row>("SELECT * FROM theatre_cases WHERE status IN ('demande','annulee') ORDER BY created_at DESC LIMIT 100").map(caseView);
export const casesForPatient = (patientId: string) => all<Row>('SELECT * FROM theatre_cases WHERE patient_id = ? ORDER BY created_at DESC', patientId).map(caseView);

/** Theatre indicators from the timestamps (ANAP definitions, simplified): no manual collection. */
export function theatreIndicators(days = 28) {
  const from = addDays(parisDay(), -days);
  const sessions = all<{ room: string; day: string; start_at: string; end_at: string }>('SELECT * FROM theatre_sessions WHERE day >= ? AND day < ?', from, parisDay());
  const done = all<Row>("SELECT * FROM theatre_cases WHERE status = 'realisee' AND planned_day >= ? AND planned_day < ? AND in_room_at IS NOT NULL AND out_room_at IS NOT NULL", from, parisDay());
  let offered = 0, used = 0, late = 0, overrun = 0, early = 0, opened = 0;
  for (const s of sessions) {
    const cases = done.filter((c) => c.room === s.room && c.planned_day === s.day).sort((a, b) => Date.parse(a.in_room_at!) - Date.parse(b.in_room_at!));
    const len = Date.parse(s.end_at) - Date.parse(s.start_at);
    offered += len;
    if (!cases.length) continue;
    opened++;
    used += cases.reduce((t, c) => t + Math.max(0, Math.min(Date.parse(c.out_room_at!), Date.parse(s.end_at)) - Math.max(Date.parse(c.in_room_at!), Date.parse(s.start_at))), 0);
    if (Date.parse(cases[0].in_room_at!) > Date.parse(s.start_at) + 15 * 60000) late++;
    const last = Date.parse(cases[cases.length - 1].out_room_at!);
    if (last > Date.parse(s.end_at)) overrun++;
    else if (last < Date.parse(s.end_at) - 60 * 60000) early++;
  }
  const cancelled = all<{ cancel_reason: string }>("SELECT cancel_reason FROM theatre_cases WHERE status IN ('annulee','reprogrammee') AND cancelled_at >= ?", parisISO(from, 0));
  const programmed = (get<{ n: number }>("SELECT COUNT(*) AS n FROM theatre_cases WHERE planned_day >= ? AND planned_day < ? AND status IN ('realisee','annulee','reprogrammee')", from, parisDay())?.n ?? 0);
  const reasons: Record<string, number> = {};
  for (const c of cancelled) reasons[c.cancel_reason] = (reasons[c.cancel_reason] ?? 0) + 1;
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
  return {
    period: { from, days }, sessions: sessions.length, operations: done.length,
    occupancyRate: pct(used, offered), occupancyTarget: 80, lateStartRate: pct(late, opened), overrunRate: pct(overrun, opened), earlyFinishRate: pct(early, opened),
    cancellationRate: pct(cancelled.length, programmed + cancelled.length), cancellations: Object.entries(reasons).map(([reason, n]) => ({ reason, label: CANCEL_REASONS[reason] ?? reason, n })).sort((a, b) => b.n - a.n),
    reprogrammings: get<{ n: number }>('SELECT COUNT(*) AS n FROM theatre_cases WHERE cloned_from IS NOT NULL AND created_at >= ?', parisISO(from, 0))?.n ?? 0,
  };
}

export { weekday };
