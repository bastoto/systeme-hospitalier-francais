import crypto from 'node:crypto';
import { all, get, nextCounter, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { getEncounter } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';
import { closeTasks, createTask } from './tasks.ts';
import { sendExternal } from './national.ts';
import { config } from '../config.ts';

/**
 * Patient transport: e-prescription and ordering, every step timestamped.
 * Real process (2.8): the doctor signs a paper or online prescription; a nurse or secretary phones
 * companies until one accepts; the patient waits. Evidence: 17 % of transport prescriptions were
 * electronic at end 2024, the prescriber's RPPS was wrong or missing in two thirds of prescriptions
 * (Occitanie), ordering platforms are "limitée à quelques établissements", and 10 % of ED patients wait
 * more than 4 h 10 between bed found and leaving (DREES 2026).
 * Here the RPPS comes from the authenticated professional (Pro Santé Connect in production), never from
 * typing; the order is allocated in turn between carriers (neutral allocation, Cour des comptes), and
 * order, acceptance, promised and actual pick-up times are recorded so delays and bed-hours lost are known.
 */
export const MODES: Record<string, string> = { ambulance: 'Ambulance', vsl: 'Véhicule sanitaire léger (VSL)', taxi_conventionne: 'Taxi conventionné' };
export const CARRIERS: { name: string; modes: string[] }[] = [
  { name: 'Ambulances du Centre (démo)', modes: ['ambulance', 'vsl'] },
  { name: 'Ambulances Saint-Michel (démo)', modes: ['ambulance', 'vsl'] },
  { name: 'VSL Services Est (démo)', modes: ['vsl'] },
  { name: 'Taxi Conventionné Démoville (démo)', modes: ['taxi_conventionne'] },
  { name: 'Taxis du Parc (démo)', modes: ['taxi_conventionne'] },
];
export const STATUS: Record<string, string> = { prescrite: 'Prescrite (e-prescription)', commandee: 'Commandée', acceptee: 'Acceptée par le transporteur', pris_en_charge: 'Patient pris en charge', annulee: 'Annulée' };

type Data = { seated: boolean; reason: string; destination: string; origin: string };
type Row = { id: string; encounter_id: string; patient_id: string; mode: string; data_enc: string; prescriber_id: string; prescriber_name: string; prescriber_rpps: string; prescribed_at: string; wanted_at: string | null; status: string; carrier: string | null; ordered_at: string | null; accepted_at: string | null; promised_at: string | null; ready_at: string | null; pickup_at: string | null; cancelled_at: string | null; cancel_reason: string | null };
type Prescriber = { id: string; display_name: string; rpps: string | null };
const aad = (id: string) => `transport_orders|${id}|data`;

export function prescribeTransport(encId: string, x: { mode: string; seated?: boolean; reason?: string; destination?: string; wantedAt?: string }, user: Prescriber) {
  if (!MODES[x.mode]) throw new Error('Mode de transport inconnu');
  // The prescriber is the authenticated professional: the RPPS is never typed (2/3 wrong on paper).
  if (!user.rpps || !/^\d{11}$/.test(user.rpps)) throw new Error('Identifiant RPPS du prescripteur absent de son identification : prescription impossible');
  const e = getEncounter(encId);
  if (!e || e.status === 'sorti') throw new Error('Séjour non actif');
  const existing = get<{ id: string }>("SELECT id FROM transport_orders WHERE encounter_id = ? AND status NOT IN ('annulee','pris_en_charge')", encId);
  if (existing) throw new Error('Un transport est déjà prescrit pour ce séjour');
  const p = getPatient(e.patientId)!;
  const plan = e.data.dischargePlan;
  const destination = x.destination?.trim() || plan?.destinationDetail || (p.identity.address ? `${p.identity.address.line}, ${p.identity.address.postalCode} ${p.identity.address.city}` : 'Domicile');
  const id = crypto.randomUUID();
  const data: Data = { seated: x.seated !== false, reason: (x.reason ?? plan?.transport?.reason ?? '').slice(0, 300), destination, origin: config.hospital.name };
  run('INSERT INTO transport_orders(id, encounter_id, patient_id, mode, data_enc, prescriber_id, prescriber_name, prescriber_rpps, prescribed_at, wanted_at, status) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    id, encId, e.patientId, x.mode, sealJson(data, aad(id)), user.id, user.display_name, user.rpps, now(), x.wantedAt ?? plan?.plannedAt ?? null, 'prescrite');
  sendExternal('spei', `Prescription électronique de transport (${MODES[x.mode]}), prescripteur RPPS ${user.rpps}`, 'Assurance maladie — SPEI', id);
  createTask({ kind: 'transport_commande', role: 'secretaire', unit: e.unit, priority: 'normale', patientId: e.patientId, encounterId: encId, ref: id, by: user.id,
    title: `Commander le transport (${MODES[x.mode]}) : ${displayName(p.identity)}`, detail: `Prescrit par ${user.display_name}. Une commande sur la plateforme suffit : le transporteur est désigné à tour de rôle.` });
  return id;
}

/** Neutral allocation: carriers serving the mode, in turn (no favoured company, no phone round). */
export function orderTransport(id: string, actor: { id: string }) {
  const r = get<Row>('SELECT * FROM transport_orders WHERE id = ?', id);
  if (!r || r.status !== 'prescrite') throw new Error('Commande impossible dans cet état');
  const eligible = CARRIERS.filter((c) => c.modes.includes(r.mode));
  const carrier = eligible[(nextCounter(`transport_rr_${r.mode}`) - 1) % eligible.length].name;
  run("UPDATE transport_orders SET status = 'commandee', carrier = ?, ordered_at = ? WHERE id = ?", carrier, now(), id);
  sendExternal('transport', `Commande de transport (${MODES[r.mode]}) pour le ${r.wanted_at ? new Date(r.wanted_at).toLocaleString('fr-FR') : 'dès que possible'}`, carrier, id);
  closeTasks('transport_commande', id, actor.id);
  return carrier;
}

/** Carrier's acceptance with a promised pick-up time (arrives from the platform; simulated in the demo). */
export function acceptTransport(id: string, promisedAt: string) {
  const r = get<Row>('SELECT * FROM transport_orders WHERE id = ?', id);
  if (!r || r.status !== 'commandee') throw new Error('Acceptation impossible');
  if (Number.isNaN(Date.parse(promisedAt))) throw new Error('Heure promise invalide');
  run("UPDATE transport_orders SET status = 'acceptee', accepted_at = ?, promised_at = ? WHERE id = ?", now(), new Date(promisedAt).toISOString(), id);
}

export function markReady(id: string) {
  const r = get<Row>('SELECT * FROM transport_orders WHERE id = ?', id);
  if (!r || ['annulee', 'pris_en_charge'].includes(r.status)) throw new Error('Transport non actif');
  run('UPDATE transport_orders SET ready_at = COALESCE(ready_at, ?) WHERE id = ?', now(), id);
}

export function markPickedUp(id: string) {
  const r = get<Row>('SELECT * FROM transport_orders WHERE id = ?', id);
  if (!r || r.status !== 'acceptee') throw new Error('Le transport doit être accepté');
  run("UPDATE transport_orders SET status = 'pris_en_charge', pickup_at = ?, ready_at = COALESCE(ready_at, ?) WHERE id = ?", now(), now(), id);
}

export function cancelTransport(id: string, reason: string, actor: { id: string }) {
  const r = get<Row>('SELECT * FROM transport_orders WHERE id = ?', id);
  if (!r || ['annulee', 'pris_en_charge'].includes(r.status)) throw new Error('Transport non actif');
  run("UPDATE transport_orders SET status = 'annulee', cancelled_at = ?, cancel_reason = ? WHERE id = ?", now(), reason.slice(0, 200) || 'annulé', id);
  if (r.carrier) sendExternal('transport', 'Annulation de la commande', r.carrier, id);
  closeTasks('transport_commande', id, actor.id);
}

const mins = (a: string | null, b: string | null) => (a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 60000) : null);

export function transportView(r: Row) {
  const p = getPatient(r.patient_id);
  const e = getEncounter(r.encounter_id);
  const data = openJson<Data>(r.data_enc, aad(r.id));
  const waitingSinceReady = r.ready_at && !r.pickup_at && r.status !== 'annulee' ? mins(r.ready_at, now()) : null;
  return {
    id: r.id, encounterId: r.encounter_id, patientId: r.patient_id, patientName: p ? displayName(p.identity) : '?', unit: e?.unit ?? null,
    mode: r.mode, modeLabel: MODES[r.mode], ...data, prescriber: r.prescriber_name, rpps: r.prescriber_rpps,
    status: r.status, statusLabel: STATUS[r.status], carrier: r.carrier, wantedAt: r.wanted_at,
    prescribedAt: r.prescribed_at, orderedAt: r.ordered_at, acceptedAt: r.accepted_at, promisedAt: r.promised_at, readyAt: r.ready_at, pickupAt: r.pickup_at, cancelledAt: r.cancelled_at, cancelReason: r.cancel_reason,
    orderToAcceptMin: mins(r.ordered_at, r.accepted_at), lateMin: r.promised_at && r.pickup_at ? mins(r.promised_at, r.pickup_at) : null, waitingSinceReady,
  };
}

export const listTransports = (active = true) =>
  all<Row>(`SELECT * FROM transport_orders ${active ? "WHERE status NOT IN ('annulee','pris_en_charge') OR pickup_at > ? OR cancelled_at > ?" : ''} ORDER BY prescribed_at DESC LIMIT 200`, ...(active ? [new Date(Date.now() - 86_400_000).toISOString(), new Date(Date.now() - 86_400_000).toISOString()] : [])).map(transportView);
export const transportsFor = (encId: string) => all<Row>('SELECT * FROM transport_orders WHERE encounter_id = ? ORDER BY prescribed_at DESC', encId).map(transportView);

const median = (v: number[]) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };

/** Delays and bed-hours lost, from the timestamps (none of this is measured today). */
export function transportMetrics(days = 30) {
  const rows = all<Row>('SELECT * FROM transport_orders WHERE prescribed_at > ?', new Date(Date.now() - days * 86_400_000).toISOString());
  const accept = rows.map((r) => mins(r.ordered_at, r.accepted_at)).filter((x): x is number => x !== null);
  const late = rows.map((r) => (r.promised_at && r.pickup_at ? mins(r.promised_at, r.pickup_at) : null)).filter((x): x is number => x !== null);
  const bedHours = rows.reduce((s, r) => s + (r.ready_at && r.pickup_at ? Math.max(0, Date.parse(r.pickup_at) - Date.parse(r.ready_at)) : 0), 0) / 3_600_000;
  const byCarrier: Record<string, number> = {};
  for (const r of rows) if (r.carrier) byCarrier[r.carrier] = (byCarrier[r.carrier] ?? 0) + 1;
  return {
    orders: rows.length, electronicRate: rows.length ? 100 : null,
    medianOrderToAcceptMin: median(accept), medianLateMin: median(late), lateShare: late.length ? Math.round((late.filter((x) => x > 15).length / late.length) * 100) : null,
    bedHoursLost: Math.round(bedHours * 10) / 10, byCarrier: Object.entries(byCarrier).map(([carrier, n]) => ({ carrier, n })),
  };
}
