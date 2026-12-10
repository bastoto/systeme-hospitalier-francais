import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { getBed, setBedStatus } from './beds.ts';
import { displayName, getPatient } from './identity.ts';

/** Stays (séjours / passages) and the clinical items attached to them. */
export type DischargePlan = {
  destination: 'domicile' | 'transfert_mco' | 'smr' | 'ehpad' | 'had' | 'autre';
  plannedAt: string;
  transport?: { needed: boolean; mode: 'ambulance' | 'vsl' | 'taxi_conventionne' | 'aucun'; reason?: string; seated?: boolean };
  workStop?: { needed: boolean; days?: number };
  followUp?: string;
  destinationDetail?: string;
};
export type EncounterData = {
  reason: string; arrivalMode?: string; referredBy?: string;
  triage?: { level: string; by: string; at: string; vitals?: Record<string, string>; pain?: string; note?: string };
  dischargePlan?: DischargePlan;
  workAccident?: { date: string; circumstances: string } | null;
};
export type Encounter = {
  id: string; patientId: string; kind: string; status: string; unit: string; bedId: string | null; triageLevel: string | null;
  arrivalAt: string; plannedDischargeAt: string | null; dischargedAt: string | null; data: EncounterData; createdBy: string;
};

const aad = (id: string) => `encounters|${id}|data`;

function toEncounter(r: any): Encounter {
  return {
    id: r.id, patientId: r.patient_id, kind: r.kind, status: r.status, unit: r.unit, bedId: r.bed_id, triageLevel: r.triage_level,
    arrivalAt: r.arrival_at, plannedDischargeAt: r.planned_discharge_at, dischargedAt: r.discharged_at, data: openJson<EncounterData>(r.data_enc, aad(r.id)), createdBy: r.created_by,
  };
}

export function getEncounter(id: string): Encounter | null {
  const r = get('SELECT * FROM encounters WHERE id = ?', id);
  return r ? toEncounter(r) : null;
}

export function patientEncounters(patientId: string) {
  return all('SELECT * FROM encounters WHERE patient_id = ? ORDER BY arrival_at DESC', patientId).map(toEncounter);
}

export function activeEncounter(patientId: string) {
  const r = get("SELECT * FROM encounters WHERE patient_id = ? AND status != 'sorti' ORDER BY arrival_at DESC LIMIT 1", patientId);
  return r ? toEncounter(r) : null;
}

function movement(encId: string, kind: string, actor: string, fromUnit?: string | null, toUnit?: string | null, bedId?: string | null) {
  run('INSERT INTO movements(encounter_id, kind, from_unit, to_unit, bed_id, at, actor) VALUES (?,?,?,?,?,?,?)', encId, kind, fromUnit ?? null, toUnit ?? null, bedId ?? null, now(), actor);
}

export function createEncounter(patientId: string, kind: string, unit: string, data: EncounterData, actor: string): Encounter {
  if (!getPatient(patientId)) throw new Error('Patient introuvable');
  if (activeEncounter(patientId)) throw new Error('Ce patient a déjà un séjour en cours');
  if (!['urgence', 'hospitalisation', 'ambulatoire'].includes(kind)) throw new Error('Type de séjour inconnu');
  const id = crypto.randomUUID();
  run(
    'INSERT INTO encounters(id, patient_id, kind, status, unit, arrival_at, data_enc, created_by) VALUES (?,?,?,?,?,?,?,?)',
    id, patientId, kind, kind === 'urgence' ? 'attente' : 'en_cours', unit, now(), sealJson(data, aad(id)), actor,
  );
  movement(id, 'admission', actor, null, unit);
  return getEncounter(id)!;
}

function saveData(id: string, data: EncounterData) {
  run('UPDATE encounters SET data_enc = ? WHERE id = ?', sealJson(data, aad(id)), id);
}

export function triage(id: string, t: { level: string; vitals?: Record<string, string>; pain?: string; note?: string }, actor: string) {
  const e = getEncounter(id);
  if (!e) throw new Error('Séjour introuvable');
  if (!['1', '2', '3A', '3B', '4', '5'].includes(t.level)) throw new Error('Niveau de tri FRENCH invalide');
  const data = { ...e.data, triage: { ...t, by: actor, at: now() } };
  saveData(id, data);
  run("UPDATE encounters SET triage_level = ?, status = 'en_cours' WHERE id = ?", t.level, id);
  return getEncounter(id)!;
}

export function assignBed(id: string, bedId: string, actor: string) {
  const e = getEncounter(id);
  if (!e) throw new Error('Séjour introuvable');
  const bed = getBed(bedId);
  if (!bed) throw new Error('Lit introuvable');
  if (bed.status !== 'libre' && !(bed.status === 'reserve' && bed.encounter_id === id)) throw new Error(`Lit ${bed.label} non disponible (${bed.status})`);
  if (e.bedId && e.bedId !== bedId) {
    const old = getBed(e.bedId);
    if (old && old.encounter_id === id) setBedStatus(e.bedId, 'libere', 'dossier', actor, 'changement de lit');
  }
  setBedStatus(bedId, 'occupe', 'dossier', actor, 'affectation', id);
  run('UPDATE encounters SET bed_id = ?, unit = ? WHERE id = ?', bedId, bed.unit, id);
  movement(id, e.unit === bed.unit ? 'changement_lit' : 'mutation', actor, e.unit, bed.unit, bedId);
  return getEncounter(id)!;
}

export function planDischarge(id: string, plan: DischargePlan, actor: string) {
  const e = getEncounter(id);
  if (!e) throw new Error('Séjour introuvable');
  if (e.status === 'sorti') throw new Error('Séjour déjà clôturé');
  saveData(id, { ...e.data, dischargePlan: plan });
  run("UPDATE encounters SET status = 'sortie_prevue', planned_discharge_at = ? WHERE id = ?", plan.plannedAt, id);
  if (e.bedId) {
    const bed = getBed(e.bedId);
    if (bed?.status === 'occupe') setBedStatus(e.bedId, 'sortie_prevue', 'dossier', actor, 'sortie prévue');
  }
  return getEncounter(id)!;
}

export function discharge(id: string, actor: string) {
  const e = getEncounter(id);
  if (!e) throw new Error('Séjour introuvable');
  if (e.status === 'sorti') throw new Error('Séjour déjà clôturé');
  run("UPDATE encounters SET status = 'sorti', discharged_at = ? WHERE id = ?", now(), id);
  movement(id, 'sortie', actor, e.unit, null, e.bedId);
  if (e.bedId) {
    const bed = getBed(e.bedId);
    if (bed && (bed.status === 'occupe' || bed.status === 'sortie_prevue')) {
      setBedStatus(e.bedId, 'libere', 'dossier', actor, 'sortie enregistrée');
    }
    run('UPDATE beds SET conflict = NULL WHERE id = ?', e.bedId);
  }
  return getEncounter(id)!;
}

export function listUnitEncounters(unit?: string, includeDischarged = false) {
  const rows = all<any>(
    `SELECT * FROM encounters WHERE ${unit ? 'unit = ? AND' : ''} ${includeDischarged ? '1=1' : "status != 'sorti'"} ORDER BY arrival_at`,
    ...(unit ? [unit] : []),
  );
  return rows.map((r) => {
    const e = toEncounter(r);
    const p = getPatient(e.patientId)!;
    const bed = e.bedId ? getBed(e.bedId) : null;
    const age = Math.floor((Date.now() - Date.parse(p.identity.birthDate)) / 31_557_600_000);
    return { ...e, patient: { id: p.id, ipp: p.ipp, name: displayName(p.identity), age, sex: p.identity.sex, status: p.status }, bedLabel: bed?.label ?? null };
  });
}

/* ---------- Clinical items ---------- */

export type ClinicalItem = { id: string; patientId: string; encounterId: string | null; kind: string; data: Record<string, any>; authorId: string; authorRole: string; createdAt: string; status: string };
const caad = (id: string) => `clinical_items|${id}|data`;

export function addClinical(patientId: string, encounterId: string | null, kind: string, data: Record<string, unknown>, author: { id: string; role: string }) {
  if (!['note', 'allergie', 'traitement', 'diagnostic', 'resultat', 'constantes'].includes(kind)) throw new Error('Type de donnée clinique inconnu');
  const id = crypto.randomUUID();
  run('INSERT INTO clinical_items(id, patient_id, encounter_id, kind, data_enc, author_id, author_role, created_at) VALUES (?,?,?,?,?,?,?,?)',
    id, patientId, encounterId, kind, sealJson(data, caad(id)), author.id, author.role, now());
  return id;
}

export function listClinical(patientId: string, encounterId?: string): ClinicalItem[] {
  const rows = all<any>(
    `SELECT * FROM clinical_items WHERE patient_id = ? AND status = 'actif' ${encounterId ? "AND (encounter_id = ? OR kind = 'allergie')" : ''} ORDER BY created_at`,
    ...(encounterId ? [patientId, encounterId] : [patientId]),
  );
  return rows.map((r) => ({ id: r.id, patientId: r.patient_id, encounterId: r.encounter_id, kind: r.kind, data: openJson(r.data_enc, caad(r.id)), authorId: r.author_id, authorRole: r.author_role, createdAt: r.created_at, status: r.status }));
}

export function retireClinical(id: string) {
  run("UPDATE clinical_items SET status = 'retire' WHERE id = ?", id);
}
