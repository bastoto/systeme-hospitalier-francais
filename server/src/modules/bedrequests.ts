import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { closeTasks, createTask } from './tasks.ts';
import { capacityByUnit, getBed, setBedStatus } from './beds.ts';
import { getEncounter } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';

/**
 * Bed requests (demandes d'hospitalisation), end to end.
 * Evidence: when the ED must phone several wards (23 % of admissions) one patient in ten waits more
 * than 15 h (DREES 2026); 69 % of bed-management cells are closed at weekends and 30 % of bed managers
 * do not know the next day's planned admissions (Cour des comptes 2024). The models that worked
 * (Poitiers, Nancy, Nantes) share one rule: the ED physician names the destination from an agreed list
 * and the cell allocates without negotiation; every refusal is logged with its reason.
 */
export const REFUSAL_REASONS: Record<string, string> = {
  pas_de_lit: 'Aucun lit disponible',
  lit_ferme: 'Lit fermé (personnel)',
  hors_specialite: 'Hors spécialité de l\'unité',
  isolement: 'Chambre seule / isolement requis',
  avis_manquant: 'Avis ou examen manquant',
  autre: 'Autre',
};

/** Bed-management cell opening hours (hospital setting). Outside them the receiving unit decides. */
export const CELL_HOURS = { weekdayStart: 8, weekdayEnd: 20, weekend: false };
/** Weekday (0 = Sunday) and hour in Paris, whatever the server's time zone. */
export function parisNow(d = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(d);
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.find((p) => p.type === 'weekday')!.value);
  return { day: wd, hour: Number(parts.find((p) => p.type === 'hour')!.value) };
}
export function cellOpen(d = new Date()) {
  const { day, hour: h } = parisNow(d);
  if (day === 0 || day === 6) return CELL_HOURS.weekend;
  return h >= CELL_HOURS.weekdayStart && h < CELL_HOURS.weekdayEnd;
}

type Req = { id: string; encounter_id: string; patient_id: string; destination: string | null; unit: string; requested_by: string; requested_at: string; status: string; bed_id: string | null; closed_at: string | null; note: string | null };

export const listDestinations = () => all<{ code: string; label: string; unit: string }>('SELECT code, label, unit FROM bed_destinations ORDER BY ord, label');

function event(requestId: string, kind: string, actor: string, x: { unit?: string; bedId?: string | null; reason?: string | null } = {}) {
  run('INSERT INTO bed_request_events(request_id, kind, unit, bed_id, reason, actor, at) VALUES (?,?,?,?,?,?,?)', requestId, kind, x.unit ?? null, x.bedId ?? null, x.reason ?? null, actor, now());
}

function notify(r: Req, by: string, title: string, detail: string) {
  // Cell open: the bed manager allocates. Closed (nights, weekends): the receiving unit decides.
  if (cellOpen()) createTask({ kind: 'demande_lit', role: 'gestionnaire_lits', priority: 'haute', patientId: r.patient_id, encounterId: r.encounter_id, ref: r.id, by, title, detail });
  else {
    createTask({ kind: 'demande_lit', role: 'infirmier', unit: r.unit, priority: 'haute', patientId: r.patient_id, encounterId: r.encounter_id, ref: r.id, by, title, detail: `${detail} Cellule de gestion des lits fermée : décision par l'unité.` });
    createTask({ kind: 'demande_lit', role: 'gestionnaire_lits', priority: 'normale', patientId: r.patient_id, encounterId: r.encounter_id, ref: r.id, by, title, detail: `${detail} (pour information à la réouverture de la cellule)` });
  }
}

const openRequest = (encId: string) => get<Req>("SELECT * FROM bed_requests WHERE encounter_id = ? AND status IN ('en_attente','lit_propose') ORDER BY requested_at DESC LIMIT 1", encId);

/** The ED physician names the destination (thesaurus) or a precise bed; one open request per stay. */
export function createBedRequest(encId: string, x: { destination?: string; bedId?: string; note?: string }, user: { id: string; display_name: string; unit: string | null }) {
  const e = getEncounter(encId);
  if (!e) throw new Error('Séjour introuvable');
  if (e.status === 'sorti') throw new Error('Séjour clôturé');
  let unit: string;
  let destination: string | null = null;
  const bed = x.bedId ? getBed(x.bedId) : undefined;
  if (bed) {
    if (bed.status !== 'libre' || bed.capacity_state.startsWith('ferme')) throw new Error(`Lit ${bed.label} non disponible`);
    unit = bed.unit;
  } else {
    const d = get<{ code: string; unit: string; label: string }>('SELECT * FROM bed_destinations WHERE code = ?', x.destination ?? '');
    if (!d) throw new Error('Choisissez une destination dans la liste');
    unit = d.unit;
    destination = d.code;
  }
  const previous = openRequest(encId);
  if (previous) cancelBedRequest(previous.id, user.id, 'remplacée par une nouvelle demande');
  const id = crypto.randomUUID();
  run('INSERT INTO bed_requests(id, encounter_id, patient_id, destination, unit, requested_by, requested_at, status, bed_id, note) VALUES (?,?,?,?,?,?,?,?,?,?)',
    id, encId, e.patientId, destination, unit, user.id, now(), bed ? 'lit_propose' : 'en_attente', bed?.id ?? null, x.note ?? null);
  event(id, 'demande', user.id, { unit, bedId: bed?.id });
  if (bed) setBedStatus(bed.id, 'reserve', 'utilisateur', user.id, `demande de placement par ${user.display_name}`, encId);
  const p = getPatient(e.patientId)!;
  const u = get<{ name: string; floor: string }>('SELECT name, floor FROM units WHERE code = ?', unit);
  const r = get<Req>('SELECT * FROM bed_requests WHERE id = ?', id)!;
  const dest = destination ? get<{ label: string }>('SELECT label FROM bed_destinations WHERE code = ?', destination)?.label : null;
  notify(r, user.id, `Demande de lit : ${displayName(p.identity)} → ${bed ? bed.label + ', ' : ''}${u?.name ?? unit}`,
    `${dest ? `Destination : ${dest}. ` : ''}Demandée par ${user.display_name} pour : ${e.data.reason}.${x.note ? ` Note : ${x.note}.` : ''}`);
  return id;
}

/** Bed manager (or receiving unit) proposes a bed: it is reserved for the patient. */
export function proposeBed(requestId: string, bedId: string, actor: string) {
  const r = get<Req>('SELECT * FROM bed_requests WHERE id = ?', requestId);
  if (!r || !['en_attente', 'lit_propose'].includes(r.status)) throw new Error('Demande non ouverte');
  const bed = getBed(bedId);
  if (!bed || bed.status !== 'libre' || bed.capacity_state.startsWith('ferme')) throw new Error('Lit non disponible');
  if (r.bed_id && r.bed_id !== bedId) { const old = getBed(r.bed_id); if (old?.status === 'reserve') setBedStatus(r.bed_id, 'libre', 'utilisateur', actor, 'proposition remplacée'); }
  setBedStatus(bedId, 'reserve', 'utilisateur', actor, 'lit proposé pour une demande d\'hospitalisation', r.encounter_id);
  run("UPDATE bed_requests SET status = 'lit_propose', bed_id = ?, unit = ? WHERE id = ?", bedId, bed.unit, requestId);
  event(requestId, 'proposition', actor, { unit: bed.unit, bedId });
}

/** Refusal by the receiving unit or the cell: logged with its reason; any reserved bed is freed. */
export function refuseBedRequest(requestId: string, reason: string, actor: string, unit: string | null) {
  const r = get<Req>('SELECT * FROM bed_requests WHERE id = ?', requestId);
  if (!r || !['en_attente', 'lit_propose'].includes(r.status)) throw new Error('Demande non ouverte');
  if (!REFUSAL_REASONS[reason]) throw new Error('Motif de refus inconnu');
  if (r.bed_id) { const b = getBed(r.bed_id); if (b?.status === 'reserve' && b.encounter_id === r.encounter_id) setBedStatus(r.bed_id, 'libre', 'utilisateur', actor, `refus : ${REFUSAL_REASONS[reason]}`); }
  run("UPDATE bed_requests SET status = 'en_attente', bed_id = NULL WHERE id = ?", requestId);
  event(requestId, 'refus', actor, { unit: unit ?? r.unit, bedId: r.bed_id, reason });
  // The request stays open: the bed manager must find another solution (no silent drop).
  closeTasks('demande_lit', requestId, actor);
  const p = getPatient(r.patient_id);
  createTask({ kind: 'demande_lit', role: 'gestionnaire_lits', priority: 'urgente', patientId: r.patient_id, encounterId: r.encounter_id, ref: requestId, by: actor,
    title: `Demande refusée, à replacer : ${p ? displayName(p.identity) : ''}`, detail: `Motif : ${REFUSAL_REASONS[reason]} (${unit ?? r.unit}).` });
}

export function cancelBedRequest(requestId: string, actor: string, note = 'annulée') {
  const r = get<Req>('SELECT * FROM bed_requests WHERE id = ?', requestId);
  if (!r || !['en_attente', 'lit_propose'].includes(r.status)) return;
  if (r.bed_id) { const b = getBed(r.bed_id); if (b?.status === 'reserve' && b.encounter_id === r.encounter_id) setBedStatus(r.bed_id, 'libre', 'utilisateur', actor, `demande ${note}`); }
  run("UPDATE bed_requests SET status = 'annulee', closed_at = ? WHERE id = ?", now(), requestId);
  event(requestId, 'annulation', actor, { reason: note });
  closeTasks('demande_lit', requestId, actor);
}

/** Called when the patient is installed in a bed: closes the open request. */
export function onInstalled(encId: string, bedId: string, actor: string) {
  const r = openRequest(encId);
  if (!r) return;
  run("UPDATE bed_requests SET status = 'installee', bed_id = ?, closed_at = ? WHERE id = ?", bedId, now(), r.id);
  event(r.id, 'installation', actor, { bedId, unit: getBed(bedId)?.unit });
  closeTasks('demande_lit', r.id, actor);
  closeTasks('demande_lit', bedId, actor); // legacy tasks keyed on the bed
}

export function requestView(r: Req) {
  const p = getPatient(r.patient_id);
  const e = getEncounter(r.encounter_id);
  const events = all<{ kind: string; unit: string | null; bed_id: string | null; reason: string | null; actor: string; at: string }>('SELECT kind, unit, bed_id, reason, actor, at FROM bed_request_events WHERE request_id = ? ORDER BY id', r.id);
  const end = r.closed_at ? Date.parse(r.closed_at) : Date.now();
  return {
    id: r.id, encounterId: r.encounter_id, patientId: r.patient_id, patientName: p ? displayName(p.identity) : '?', fromUnit: e?.unit ?? null, reason: e?.data.reason ?? '',
    triageLevel: e?.triageLevel ?? null, destination: r.destination, destinationLabel: r.destination ? get<{ label: string }>('SELECT label FROM bed_destinations WHERE code = ?', r.destination)?.label ?? r.destination : null,
    unit: r.unit, unitName: get<{ name: string }>('SELECT name FROM units WHERE code = ?', r.unit)?.name ?? r.unit,
    status: r.status, bedId: r.bed_id, bedLabel: r.bed_id ? getBed(r.bed_id)?.label ?? null : null, requestedAt: r.requested_at, closedAt: r.closed_at,
    requestedBy: get<{ display_name: string }>('SELECT display_name FROM users WHERE id = ?', r.requested_by)?.display_name ?? '?',
    waitedMin: Math.round((end - Date.parse(r.requested_at)) / 60000),
    refusals: events.filter((x) => x.kind === 'refus').map((x) => ({ unit: x.unit, reason: REFUSAL_REASONS[x.reason ?? ''] ?? x.reason, at: x.at })),
    events,
  };
}

export const openBedRequests = () => all<Req>("SELECT * FROM bed_requests WHERE status IN ('en_attente','lit_propose') ORDER BY requested_at").map(requestView);
export const bedRequestForEncounter = (encId: string) => { const r = get<Req>('SELECT * FROM bed_requests WHERE encounter_id = ? ORDER BY requested_at DESC LIMIT 1', encId); return r ? requestView(r) : null; };

/* ---------------- Forecast: BJML, planned admissions, expected discharges ---------------- */

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * BJML (besoin journalier minimal en lits): beds a unit should keep for unscheduled admissions from
 * the ED on a given weekday. Method (hospital setting): 80th percentile of the same weekday over the
 * last 8 weeks of ED admissions to the unit.
 */
export function bjml(unit: string, day = new Date(Date.now() + 86_400_000)) {
  const weekday = day.getDay();
  const values = all<{ day: string; ed_admissions: number }>("SELECT day, ed_admissions FROM flow_history WHERE unit = ? AND day >= ? ORDER BY day", unit, isoDay(new Date(day.getTime() - 56 * 86_400_000)))
    .filter((r) => new Date(r.day + 'T12:00:00').getDay() === weekday).map((r) => r.ed_admissions).sort((a, b) => a - b);
  if (!values.length) return { value: 0, samples: 0 };
  return { value: values[Math.min(values.length - 1, Math.ceil(0.8 * values.length) - 1)], samples: values.length };
}

export function forecast() {
  const tomorrow = new Date(Date.now() + 86_400_000);
  const td = isoDay(tomorrow);
  return capacityByUnit().filter((u) => u.kind !== 'urgences').map((u) => {
    const planned = all<{ id: string; label: string }>("SELECT id, label FROM planned_admissions WHERE unit = ? AND planned_date = ? AND status = 'prevue'", u.unit, td);
    const forecastDischarges = get<{ n: number }>(
      `SELECT COUNT(*) AS n FROM discharge_forecasts f JOIN encounters e ON e.id = f.encounter_id
       WHERE e.unit = ? AND e.status != 'sorti' AND f.forecast_date IS NOT NULL AND f.forecast_date <= ?`, u.unit, td)?.n ?? 0;
    const expectedOut = Math.max(u.sortiesPrevues, forecastDischarges) + u.liberes + u.nettoyage;
    const need = bjml(u.unit, tomorrow);
    const pending = get<{ n: number }>("SELECT COUNT(*) AS n FROM bed_requests WHERE unit = ? AND status IN ('en_attente','lit_propose')", u.unit)?.n ?? 0;
    const balance = u.libres + expectedOut - planned.length - need.value - pending;
    return { unit: u.unit, name: u.name, libres: u.libres, expectedOut, planned: planned.length, plannedList: planned, bjml: need.value, bjmlSamples: need.samples, pendingRequests: pending, balance };
  });
}

/** Refusal statistics: which units refuse, and why (evidence for the bed-management committee). */
export function refusalStats(days = 30) {
  return all<{ unit: string; reason: string; n: number }>(
    "SELECT unit, reason, COUNT(*) AS n FROM bed_request_events WHERE kind = 'refus' AND at > ? GROUP BY unit, reason ORDER BY n DESC",
    new Date(Date.now() - days * 86_400_000).toISOString()).map((r) => ({ ...r, label: REFUSAL_REASONS[r.reason] ?? r.reason }));
}
