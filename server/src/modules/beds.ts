import { all, get, now, run } from '../db.ts';
import { createTask, closeTasks } from './tasks.ts';
import { publishRor } from './national.ts';
import { displayName, getPatient } from './identity.ts';
import { can, type User } from '../auth.ts';

/*
 * Who may place a patient in a bed. In French hospitals placement rights follow the care unit
 * (service), which usually occupies a floor or a wing: a unit's staff place patients in their own
 * unit; the bed manager (cellule de gestion des lits) places anywhere, including "hébergement"
 * in another specialty; others (e.g. the emergency department sending a patient upstairs) request
 * a bed, which the receiving unit or the bed manager validates.
 */
const UNIT_SCOPE: Record<string, string[]> = { URG: ['URG', 'UHCD'] }; // the ED team also runs the short-stay unit

export function canPlace(user: User, bed: { unit: string }) {
  if (can(user, 'bed.manage')) return true;
  if (!can(user, 'bed.update') || !user.unit) return false;
  return (UNIT_SCOPE[user.unit] ?? [user.unit]).includes(bed.unit);
}
export const canRequest = (user: User, bed: { unit: string }) => !canPlace(user, bed) && can(user, 'bed.request');

/**
 * Bed and flow model. A "bed" is kept as distinct layers:
 *   - location (unit, room, position; zone reported by a tag for mobile stretchers)
 *   - capacity (ouvert / fermé faute de personnel / fermé travaux / supplémentaire) — what the ROR counts
 *   - occupancy (which stay occupies it) — the patient record always wins
 *   - readiness (sortie prévue → libéré → nettoyage → libre) — where physical signals add value
 *   - physical asset (a paired device, if any)
 */
export type BedStatus = 'libre' | 'reserve' | 'occupe' | 'sortie_prevue' | 'libere' | 'nettoyage';
export type Bed = {
  id: string; unit: string; room_id: string | null; label: string; kind: string; capacity_state: string; status: BedStatus;
  encounter_id: string | null; conflict: string | null; zone: string | null; status_since: string; x: number; y: number;
};

const TRANSITIONS: Record<BedStatus, BedStatus[]> = {
  libre: ['reserve', 'occupe'],
  reserve: ['occupe', 'libre'],
  occupe: ['sortie_prevue', 'libere'],
  sortie_prevue: ['occupe', 'libere'],
  libere: ['nettoyage'],
  nettoyage: ['libre'],
};

export function getBed(id: string) {
  return get<Bed>('SELECT * FROM beds WHERE id = ?', id);
}

export function setBedStatus(bedId: string, to: BedStatus, source: 'dossier' | 'dispositif' | 'utilisateur' | 'workflow', actor: string, detail?: string, encounterId?: string | null) {
  const bed = getBed(bedId);
  if (!bed) throw new Error('Lit introuvable');
  if (bed.status === to && encounterId === undefined) return bed;
  if (bed.status !== to && !TRANSITIONS[bed.status].includes(to)) throw new Error(`Transition impossible : ${bed.status} → ${to}`);
  if (to === 'occupe' || to === 'reserve') {
    if (bed.capacity_state === 'ferme_personnel' || bed.capacity_state === 'ferme_travaux') throw new Error('Lit fermé : réouverture nécessaire avant affectation');
  }
  const enc = encounterId !== undefined ? encounterId : to === 'libre' || to === 'nettoyage' ? null : bed.encounter_id;
  run('UPDATE beds SET status = ?, encounter_id = ?, status_since = ?, conflict = CASE WHEN ? IN (\'libre\',\'nettoyage\',\'libere\') THEN NULL ELSE conflict END WHERE id = ?', to, enc, now(), to, bedId);
  run('INSERT INTO bed_events(bed_id, from_status, to_status, source, detail, at, actor) VALUES (?,?,?,?,?,?,?)', bedId, bed.status, to, source, detail ?? null, now(), actor);
  if (to === 'libere') {
    createTask({ kind: 'bionettoyage', title: `Bionettoyage ${bed.label}`, detail: 'Lit libéré : nettoyage à réaliser avant nouvelle affectation.', role: 'gestionnaire_lits', priority: 'haute', ref: bedId, by: 'workflow' });
  }
  if (to === 'libre') closeTasks('bionettoyage', bedId, actor);
  syncRor(actor);
  return getBed(bedId)!;
}

export function setCapacity(bedId: string, state: string, actor: string, reason?: string) {
  const bed = getBed(bedId);
  if (!bed) throw new Error('Lit introuvable');
  if (!['ouvert', 'ferme_personnel', 'ferme_travaux', 'supplementaire'].includes(state)) throw new Error('État de capacité inconnu');
  if (state.startsWith('ferme') && bed.status !== 'libre') throw new Error('Seul un lit libre peut être fermé');
  run('UPDATE beds SET capacity_state = ? WHERE id = ?', state, bedId);
  run('INSERT INTO bed_events(bed_id, from_status, to_status, source, detail, at, actor) VALUES (?,?,?,?,?,?,?)', bedId, bed.capacity_state, state, 'utilisateur', reason ?? 'capacité', now(), actor);
  syncRor(actor);
  return getBed(bedId)!;
}

/** Physical signal from a bed button. Proposes the next readiness step; never overrides the record. */
export function handleBedButton(bedId: string, deviceSerial: string) {
  const bed = getBed(bedId);
  if (!bed) throw new Error('Lit introuvable');
  const actor = `dispositif:${deviceSerial}`;
  if (bed.status === 'occupe' || bed.status === 'sortie_prevue' || bed.status === 'reserve') {
    const enc = bed.encounter_id ? get<{ id: string; status: string; patient_id: string }>('SELECT id, status, patient_id FROM encounters WHERE id = ?', bed.encounter_id) : undefined;
    if (enc && enc.status !== 'sorti') {
      const msg = 'Départ physique signalé par le bouton du lit, mais le séjour est toujours ouvert dans le dossier.';
      run('UPDATE beds SET conflict = ? WHERE id = ?', msg, bedId);
      run('INSERT INTO bed_events(bed_id, from_status, to_status, source, detail, at, actor) VALUES (?,?,?,?,?,?,?)', bedId, bed.status, bed.status, 'dispositif', 'conflit : ' + msg, now(), actor);
      createTask({ kind: 'conflit_lit', title: `${bed.label} : départ signalé, sortie non enregistrée`, detail: msg + ' Clôturer la sortie ou corriger le signal.', role: 'gestionnaire_lits', priority: 'haute', patientId: enc.patient_id, encounterId: enc.id, ref: bedId, by: actor });
      return { action: 'conflit', bed: getBed(bedId)! };
    }
    return { action: 'libere', bed: setBedStatus(bedId, 'libere', 'dispositif', actor, 'bouton : patient parti') };
  }
  if (bed.status === 'libere') return { action: 'nettoyage', bed: setBedStatus(bedId, 'nettoyage', 'dispositif', actor, 'bouton : nettoyage commencé') };
  if (bed.status === 'nettoyage') return { action: 'libre', bed: setBedStatus(bedId, 'libre', 'dispositif', actor, 'bouton : nettoyage terminé') };
  run('INSERT INTO bed_events(bed_id, from_status, to_status, source, detail, at, actor) VALUES (?,?,?,?,?,?,?)', bedId, bed.status, bed.status, 'dispositif', 'appui ignoré (lit déjà libre)', now(), actor);
  return { action: 'ignore', bed };
}

export function updateZone(bedId: string, zone: string) {
  const bed = getBed(bedId);
  if (!bed) return;
  if (bed.zone !== zone) {
    run('UPDATE beds SET zone = ? WHERE id = ?', zone, bedId);
    run('INSERT INTO bed_events(bed_id, from_status, to_status, source, detail, at, actor) VALUES (?,?,?,?,?,?,?)', bedId, bed.status, bed.status, 'dispositif', `zone : ${zone}`, now(), 'balise');
  }
}

export function listBeds(unit?: string, user?: User) {
  const beds = unit ? all<Bed>('SELECT * FROM beds WHERE unit = ? ORDER BY label', unit) : all<Bed>('SELECT * FROM beds ORDER BY unit, label');
  const devices = all<{ serial: string; bed_id: string; kind: string; battery: number | null; last_seen: string | null }>("SELECT serial, bed_id, kind, battery, last_seen FROM devices WHERE status = 'appaire'");
  return beds.map((b) => {
    let occupant: { name: string; ipp: string; encounterId: string; patientId: string } | null = null;
    if (b.encounter_id) {
      const e = get<{ id: string; patient_id: string }>('SELECT id, patient_id FROM encounters WHERE id = ?', b.encounter_id);
      const p = e ? getPatient(e.patient_id) : null;
      if (p && e) occupant = { name: displayName(p.identity), ipp: p.ipp, encounterId: e.id, patientId: p.id };
    }
    return { ...b, occupant, devices: devices.filter((d) => d.bed_id === b.id), canPlace: user ? canPlace(user, b) : false, canRequest: user ? canRequest(user, b) : false };
  });
}

export function listRooms(unit?: string) {
  return unit ? all('SELECT * FROM rooms WHERE unit = ? ORDER BY label', unit) : all('SELECT * FROM rooms ORDER BY unit, label');
}

export function capacityByUnit() {
  const units = all<{ code: string; name: string; kind: string; ror_id: string | null }>('SELECT * FROM units ORDER BY code');
  return units.map((u) => {
    const beds = all<Bed>("SELECT * FROM beds WHERE unit = ? AND kind != 'brancard'", u.code);
    const open = beds.filter((b) => b.capacity_state === 'ouvert' || b.capacity_state === 'supplementaire');
    const count = (s: BedStatus) => open.filter((b) => b.status === s).length;
    return {
      unit: u.code, name: u.name, kind: u.kind,
      installes: beds.filter((b) => b.capacity_state !== 'supplementaire').length,
      ouverts: open.length,
      fermesPersonnel: beds.filter((b) => b.capacity_state === 'ferme_personnel').length,
      fermesTravaux: beds.filter((b) => b.capacity_state === 'ferme_travaux').length,
      libres: count('libre'), reserves: count('reserve'), occupes: count('occupe'), sortiesPrevues: count('sortie_prevue'),
      liberes: count('libere'), nettoyage: count('nettoyage'),
      disponiblesPrevisionnels: count('sortie_prevue') + count('libere') + count('nettoyage'),
      conflits: beds.filter((b) => b.conflict).length,
    };
  });
}

/** Mean minutes between "patient left" and "bed available again" (a metric no one publishes today). */
export function turnaroundMinutes(): number | null {
  const rows = all<{ bed_id: string; to_status: string; at: string }>("SELECT bed_id, to_status, at FROM bed_events WHERE to_status IN ('libere','libre') ORDER BY bed_id, id");
  const durations: number[] = [];
  const started = new Map<string, number>();
  for (const r of rows) {
    if (r.to_status === 'libere') started.set(r.bed_id, Date.parse(r.at));
    else if (started.has(r.bed_id)) { durations.push((Date.parse(r.at) - started.get(r.bed_id)!) / 60000); started.delete(r.bed_id); }
  }
  if (!durations.length) return null;
  return Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10;
}

/**
 * Automatic ROR feed: after every bed change, a unit whose figures changed is republished. No manual
 * entry (the Cour des comptes judges the ROR unreliable because it depends on typing; CHU d'Angers
 * once seconded three full-time nurses to feed it).
 */
export function syncRor(actor: string) {
  for (const u of capacityByUnit()) {
    const snapshot = `${u.ouverts}|${u.libres}|${u.disponiblesPrevisionnels}|${u.fermesPersonnel + u.fermesTravaux}`;
    const last = get<{ snapshot: string }>('SELECT snapshot FROM ror_publications WHERE unit = ?', u.unit);
    if (last?.snapshot === snapshot) continue;
    publishRor(`${u.name} : ${u.ouverts} lits ouverts, ${u.libres} disponibles, ${u.disponiblesPrevisionnels} disponibles prévisionnels, ${u.fermesPersonnel + u.fermesTravaux} fermés (publication automatique)`);
    run('INSERT INTO ror_publications(unit, snapshot, at) VALUES (?,?,?) ON CONFLICT(unit) DO UPDATE SET snapshot = excluded.snapshot, at = excluded.at', u.unit, snapshot, now());
  }
  void actor;
}

export const rorStatus = () => all<{ unit: string; snapshot: string; at: string }>('SELECT * FROM ror_publications');

export function publishCapacityToRor(actor: string) {
  const cap = capacityByUnit();
  for (const u of cap) {
    publishRor(`${u.name} : ${u.ouverts} lits ouverts, ${u.libres} disponibles, ${u.disponiblesPrevisionnels} disponibles prévisionnels, ${u.fermesPersonnel + u.fermesTravaux} fermés`);
  }
  run('INSERT INTO workflow_runs(workflow, trigger_event, ref, steps, status, at, duration_ms) VALUES (?,?,?,?,?,?,?)',
    'Publication des disponibilités ROR', 'manuel', actor, JSON.stringify(cap.map((u) => ({ step: u.name, result: `${u.libres} libres / ${u.ouverts} ouverts` }))), 'ok', now(), 0);
  return cap;
}
