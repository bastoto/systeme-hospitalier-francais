import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { getEncounter, listClinical } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';
import { closeTasks, createTask } from './tasks.ts';
import { forecastFor, setDelayReason, setForecastDate } from './dischargeforecast.ts';
import { sendExternal } from './national.ts';

/**
 * Complex discharge: orientation requests (ViaTrajectoire) and the home-discharge checklist.
 * Real process (wards, 2.2): the doctor writes the medical part of the ViaTrajectoire file, often
 * re-typing the record; the social worker writes the social part; the file goes to several
 * establishments and replies are chased by phone. Evidence: "jusqu'à plusieurs dizaines" of parallel
 * requests per patient (Cour des comptes 2026), 30 % of avoidable days waiting for SMR and 42 % for
 * home help (ARS Pays de la Loire), CHU Nantes HAD packs assembled by hand.
 * Here the medical part is pre-filled from the record (each field shows its source), both parts are
 * signed by the professional responsible, parallel requests are capped, replies and reminders are
 * tracked, and confirming one admission withdraws the other requests so their places are freed.
 */
export const KINDS: Record<string, string> = { smr: 'Soins médicaux et de réadaptation (SMR)', ehpad: 'EHPAD', usld: 'USLD (soins de longue durée)', had: 'Hospitalisation à domicile (HAD)' };
export const DIRECTORY: Record<string, string[]> = {
  smr: ['SMR respiratoire Les Tilleuls (démo)', 'SMR polyvalent Saint-Roch (démo)', 'SMR gériatrique Les Cèdres (démo)', 'SMR locomoteur Val-Fleuri (démo)', 'SMR cardiologique Bellevue (démo)', 'SMR polyvalent du Parc (démo)'],
  ehpad: ['EHPAD Les Glycines (démo)', 'EHPAD Résidence du Lac (démo)', 'EHPAD Saint-Joseph (démo)', 'EHPAD Les Charmilles (démo)', 'EHPAD Le Verger (démo)', 'EHPAD Les Hortensias (démo)'],
  usld: ['USLD Démoville (démo)', 'USLD du Centre (démo)'],
  had: ['HAD Démoville Santé (démo)', 'HAD Croix-Bleue (démo)'],
};
/** Hospital rule: no more than this many establishments solicited at once (avoids "dozens" of requests). */
export const MAX_PARALLEL = 5;
/** No reply after this delay: automatic reminder through the platform; after two, a call task. */
export const REMINDER_HOURS = 72;
const KIND_TO_DELAY: Record<string, string> = { smr: 'smr', ehpad: 'ehpad', usld: 'ehpad', had: 'had' };

export type MedicalPart = {
  reason: string; diagnoses: string[]; allergies: string[]; treatments: string[]; recentNotes: { title: string; text: string; at: string }[];
  autonomy: string; careNeeds: string; goals: string; sources: string[];
};
export type SocialPart = { living: string; entourage: string; currentHelp: string; protection: string; financial: string; wishes: string; consent: boolean };
type Row = { id: string; encounter_id: string; patient_id: string; kind: string; status: string; medical_enc: string; social_enc: string; medical_signed_by: string | null; medical_signed_at: string | null; social_signed_by: string | null; social_signed_at: string | null; sent_at: string | null; closed_at: string | null; created_by: string; created_at: string };
type Target = { id: string; request_id: string; establishment: string; status: string; proposed_date: string | null; reason: string | null; sent_at: string; answered_at: string | null; reminders: number; last_reminder_at: string | null };
type Actor = { id: string; display_name: string; role: string; unit: string | null };

const mad = (id: string) => `orientation_requests|${id}|medical`;
const sad = (id: string) => `orientation_requests|${id}|social`;
const userName = (id: string | null) => (id ? get<{ display_name: string }>('SELECT display_name FROM users WHERE id = ?', id)?.display_name ?? id : null);

/** Medical part pre-filled from structured data: nothing re-typed, every block names its source. */
function prefill(encId: string): MedicalPart {
  const e = getEncounter(encId)!;
  const items = listClinical(e.patientId, encId);
  const of = (k: string) => items.filter((i) => i.kind === k);
  return {
    reason: e.data.reason,
    diagnoses: of('diagnostic').map((x) => String(x.data.label)),
    allergies: of('allergie').map((x) => `${x.data.substance}${x.data.reaction ? ` (${x.data.reaction})` : ''}`),
    treatments: of('traitement').map((x) => `${x.data.name} — ${x.data.dose}${x.data.duration ? `, ${x.data.duration}` : ''}`),
    recentNotes: of('note').slice(-2).map((n) => ({ title: String(n.data.title ?? 'Note'), text: String(n.data.text ?? ''), at: n.createdAt })),
    autonomy: '', careNeeds: '', goals: '',
    sources: ['motif du séjour', `${of('diagnostic').length} diagnostic(s)`, `${of('allergie').length} allergie(s)`, `${of('traitement').length} prescription(s)`, `${Math.min(2, of('note').length)} note(s) récente(s)`],
  };
}

export function createOrientation(encId: string, kind: string, user: Actor) {
  if (!KINDS[kind]) throw new Error('Type d\'orientation inconnu');
  const e = getEncounter(encId);
  if (!e || e.status === 'sorti') throw new Error('Séjour non actif');
  const open = get<{ id: string }>("SELECT id FROM orientation_requests WHERE encounter_id = ? AND kind = ? AND status IN ('brouillon','envoyee')", encId, kind);
  if (open) return open.id;
  const id = crypto.randomUUID();
  const social: SocialPart = { living: '', entourage: '', currentHelp: '', protection: '', financial: '', wishes: '', consent: false };
  run('INSERT INTO orientation_requests(id, encounter_id, patient_id, kind, status, medical_enc, social_enc, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id, encId, e.patientId, kind, 'brouillon', sealJson(prefill(encId), mad(id)), sealJson(social, sad(id)), user.id, now());
  const p = getPatient(e.patientId)!;
  createTask({ kind: 'orientation_social', role: 'assistant_social', priority: 'haute', patientId: e.patientId, encounterId: encId, ref: id, by: user.id,
    title: `Volet social ${KINDS[kind]} à compléter : ${displayName(p.identity)}`, detail: `Demande ouverte par ${user.display_name} (${e.unit}). Le volet médical est pré-rempli depuis le dossier.` });
  return id;
}

export function updatePart(id: string, part: 'medical' | 'social', patch: Record<string, unknown>, user: Actor) {
  const r = get<Row>('SELECT * FROM orientation_requests WHERE id = ?', id);
  if (!r || r.status !== 'brouillon') throw new Error('Demande non modifiable (déjà envoyée)');
  if (part === 'medical') {
    const m = openJson<MedicalPart>(r.medical_enc, mad(id));
    for (const k of ['autonomy', 'careNeeds', 'goals'] as const) if (typeof patch[k] === 'string') m[k] = patch[k] as string;
    run('UPDATE orientation_requests SET medical_enc = ?, medical_signed_by = NULL, medical_signed_at = NULL WHERE id = ?', sealJson(m, mad(id)), id);
  } else {
    const s = openJson<SocialPart>(r.social_enc, sad(id));
    for (const k of ['living', 'entourage', 'currentHelp', 'protection', 'financial', 'wishes'] as const) if (typeof patch[k] === 'string') s[k] = patch[k] as string;
    if (typeof patch.consent === 'boolean') s.consent = patch.consent;
    run('UPDATE orientation_requests SET social_enc = ?, social_signed_by = NULL, social_signed_at = NULL WHERE id = ?', sealJson(s, sad(id)), id);
  }
  void user;
}

/** Each part is signed by the professional responsible for it (doctor / social worker). */
export function signPart(id: string, part: 'medical' | 'social', user: Actor) {
  const r = get<Row>('SELECT * FROM orientation_requests WHERE id = ?', id);
  if (!r || r.status !== 'brouillon') throw new Error('Demande non modifiable');
  if (part === 'medical') {
    const m = openJson<MedicalPart>(r.medical_enc, mad(id));
    const missing = [!m.autonomy.trim() && 'autonomie', !m.careNeeds.trim() && 'soins requis'].filter(Boolean);
    if (missing.length) throw new Error(`Volet médical incomplet : ${missing.join(', ')}`);
    run('UPDATE orientation_requests SET medical_signed_by = ?, medical_signed_at = ? WHERE id = ?', user.id, now(), id);
  } else {
    const s = openJson<SocialPart>(r.social_enc, sad(id));
    if (!s.living.trim()) throw new Error('Volet social incomplet : mode de vie');
    if (!s.consent) throw new Error('Le consentement du patient (ou de son représentant) à la démarche est requis');
    run('UPDATE orientation_requests SET social_signed_by = ?, social_signed_at = ? WHERE id = ?', user.id, now(), id);
    closeTasks('orientation_social', id, user.id);
  }
}

export function sendOrientation(id: string, establishments: string[], user: Actor) {
  const r = get<Row>('SELECT * FROM orientation_requests WHERE id = ?', id);
  if (!r || !['brouillon', 'envoyee'].includes(r.status)) throw new Error('Demande non ouverte');
  if (!r.medical_signed_at || !r.social_signed_at) throw new Error('Les deux volets doivent être signés avant l\'envoi');
  const known = new Set(DIRECTORY[r.kind]);
  const list = [...new Set(establishments)].filter((x) => known.has(x));
  if (!list.length) throw new Error('Choisissez au moins un établissement de l\'annuaire');
  const already = all<Target>('SELECT * FROM orientation_targets WHERE request_id = ?', id);
  const active = already.filter((t) => ['envoyee', 'en_etude', 'accord', 'liste_attente'].includes(t.status)).length;
  const fresh = list.filter((x) => !already.some((t) => t.establishment === x));
  if (active + fresh.length > MAX_PARALLEL) throw new Error(`Au plus ${MAX_PARALLEL} établissements sollicités en parallèle (${active} déjà en cours)`);
  for (const est of fresh) {
    run('INSERT INTO orientation_targets(id, request_id, establishment, status, sent_at) VALUES (?,?,?,?,?)', crypto.randomUUID(), id, est, 'envoyee', now());
    sendExternal('viatrajectoire', `Demande ${KINDS[r.kind]} transmise (volets médical et social signés)`, est, id);
  }
  run("UPDATE orientation_requests SET status = 'envoyee', sent_at = COALESCE(sent_at, ?) WHERE id = ?", now(), id);
  // A medically fit patient now waits for this solution: the delay reason follows automatically.
  const f = forecastFor(r.encounter_id);
  if (f?.fitAt && !f.delayReason) setDelayReason(r.encounter_id, KIND_TO_DELAY[r.kind], `Demande ${r.kind.toUpperCase()} envoyée à ${fresh.length} établissement(s)`, user.id);
  return fresh.length;
}

/** Reply from an establishment (arrives through the platform; simulated in the demo). */
export function answerTarget(targetId: string, status: string, x: { proposedDate?: string; reason?: string }, actor: string) {
  const t = get<Target>('SELECT * FROM orientation_targets WHERE id = ?', targetId);
  if (!t || !['envoyee', 'en_etude', 'liste_attente'].includes(t.status)) throw new Error('Réponse impossible');
  if (!['en_etude', 'accord', 'refus', 'liste_attente'].includes(status)) throw new Error('Réponse inconnue');
  if (status === 'accord' && !/^\d{4}-\d{2}-\d{2}$/.test(x.proposedDate ?? '')) throw new Error('Date d\'admission proposée requise');
  run('UPDATE orientation_targets SET status = ?, proposed_date = ?, reason = ?, answered_at = ? WHERE id = ?', status, x.proposedDate ?? null, x.reason ?? null, now(), targetId);
  if (status === 'accord') {
    const r = get<Row>('SELECT * FROM orientation_requests WHERE id = ?', t.request_id)!;
    const e = getEncounter(r.encounter_id)!;
    const p = getPatient(r.patient_id)!;
    for (const role of ['medecin', 'assistant_social'] as const) {
      createTask({ kind: 'orientation_accord', role, unit: role === 'medecin' ? e.unit : null, priority: 'haute', patientId: r.patient_id, encounterId: r.encounter_id, ref: `${targetId}:${role}`, by: actor,
        title: `Accord ${t.establishment} pour ${displayName(p.identity)}`, detail: `Admission proposée le ${x.proposedDate}. Confirmer avec le patient et l'entourage : les autres demandes seront retirées automatiquement.` });
    }
  }
}

/** Confirmation: the forecast date follows, other requests are withdrawn (places freed for others). */
export function confirmAdmission(targetId: string, user: Actor) {
  const t = get<Target>('SELECT * FROM orientation_targets WHERE id = ?', targetId);
  if (!t || t.status !== 'accord') throw new Error('Seul un accord peut être confirmé');
  const r = get<Row>('SELECT * FROM orientation_requests WHERE id = ?', t.request_id)!;
  for (const o of all<Target>("SELECT * FROM orientation_targets WHERE request_id = ? AND id != ? AND status IN ('envoyee','en_etude','accord','liste_attente')", r.id, targetId)) {
    run("UPDATE orientation_targets SET status = 'retiree', answered_at = ? WHERE id = ?", now(), o.id);
    sendExternal('viatrajectoire', 'Demande retirée : admission confirmée ailleurs', o.establishment, r.id);
  }
  run("UPDATE orientation_targets SET status = 'confirmee' WHERE id = ?", targetId);
  run("UPDATE orientation_requests SET status = 'admission_confirmee', closed_at = ? WHERE id = ?", now(), r.id);
  sendExternal('viatrajectoire', `Admission confirmée le ${t.proposed_date}`, t.establishment, r.id);
  setForecastDate(r.encounter_id, t.proposed_date!, user.id);
  setDelayReason(r.encounter_id, KIND_TO_DELAY[r.kind], `Admission confirmée : ${t.establishment}, le ${t.proposed_date}`, user.id);
  run("UPDATE tasks SET status = 'fait', done_at = ?, done_by = ? WHERE kind = 'orientation_accord' AND status = 'a_faire' AND substr(ref, 1, 36) IN (SELECT id FROM orientation_targets WHERE request_id = ?)", now(), user.id, r.id);
}

export function cancelOrientation(id: string, user: Actor) {
  const r = get<Row>('SELECT * FROM orientation_requests WHERE id = ?', id);
  if (!r || !['brouillon', 'envoyee'].includes(r.status)) return;
  for (const o of all<Target>("SELECT * FROM orientation_targets WHERE request_id = ? AND status IN ('envoyee','en_etude','accord','liste_attente')", id)) {
    run("UPDATE orientation_targets SET status = 'retiree', answered_at = ? WHERE id = ?", now(), o.id);
    sendExternal('viatrajectoire', 'Demande retirée', o.establishment, id);
  }
  run("UPDATE orientation_requests SET status = 'annulee', closed_at = ? WHERE id = ?", now(), id);
  closeTasks('orientation_social', id, user.id);
}

/** No reply after 72 h: automatic reminder through the platform; after two, a task to phone. */
export function sweepOrientations(actor = 'agent-orientation') {
  const limit = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  for (const t of all<Target>("SELECT * FROM orientation_targets WHERE status IN ('envoyee','en_etude') AND COALESCE(last_reminder_at, sent_at) < ?", limit(REMINDER_HOURS))) {
    const r = get<Row>('SELECT * FROM orientation_requests WHERE id = ?', t.request_id);
    if (!r || r.status !== 'envoyee') continue;
    if (t.reminders < 2) {
      run('UPDATE orientation_targets SET reminders = reminders + 1, last_reminder_at = ? WHERE id = ?', now(), t.id);
      sendExternal('viatrajectoire', `Relance automatique n° ${t.reminders + 1} (sans réponse depuis ${REMINDER_HOURS} h)`, t.establishment, r.id);
    } else {
      const p = getPatient(r.patient_id);
      createTask({ kind: 'orientation_relance', role: 'assistant_social', priority: 'normale', patientId: r.patient_id, encounterId: r.encounter_id, ref: t.id, by: actor,
        title: `Sans réponse après 2 relances : ${t.establishment}`, detail: `${p ? displayName(p.identity) : ''} — appeler l'établissement ou élargir la recherche.` });
    }
  }
}

export function orientationView(r: Row) {
  const p = getPatient(r.patient_id);
  const e = getEncounter(r.encounter_id);
  return {
    id: r.id, encounterId: r.encounter_id, patientId: r.patient_id, patientName: p ? displayName(p.identity) : '?', unit: e?.unit ?? null,
    kind: r.kind, kindLabel: KINDS[r.kind], status: r.status, createdAt: r.created_at, sentAt: r.sent_at,
    medical: openJson<MedicalPart>(r.medical_enc, mad(r.id)), social: openJson<SocialPart>(r.social_enc, sad(r.id)),
    medicalSigned: r.medical_signed_at ? { by: userName(r.medical_signed_by), at: r.medical_signed_at } : null,
    socialSigned: r.social_signed_at ? { by: userName(r.social_signed_by), at: r.social_signed_at } : null,
    targets: all<Target>('SELECT * FROM orientation_targets WHERE request_id = ? ORDER BY sent_at', r.id).map((t) => ({ id: t.id, establishment: t.establishment, status: t.status, proposedDate: t.proposed_date, reason: t.reason, sentAt: t.sent_at, answeredAt: t.answered_at, reminders: t.reminders })),
    directory: DIRECTORY[r.kind], maxParallel: MAX_PARALLEL,
  };
}
export const orientationsFor = (encId: string) => all<Row>('SELECT * FROM orientation_requests WHERE encounter_id = ? ORDER BY created_at DESC', encId).map(orientationView);
export const openOrientations = () => all<Row>("SELECT * FROM orientation_requests WHERE status IN ('brouillon','envoyee') ORDER BY created_at").map(orientationView);

/* ---------------- Home-discharge checklist ---------------- */

export const HOME_ITEMS: Record<string, string> = {
  aide_domicile: 'Aide à domicile / APA (conseil départemental)', ssiad: 'SSIAD (soins infirmiers à domicile)', ide_liberal: 'Infirmier(ère) libéral(e)',
  prado: 'PRADO (retour à domicile, assurance maladie)', materiel: 'Matériel médical (lit, fauteuil, oxygène)', portage_repas: 'Portage des repas',
  teleassistance: 'Téléassistance', kine: 'Kinésithérapeute libéral', had: 'HAD (hospitalisation à domicile)',
};
export const HOME_STATUS: Record<string, string> = { non_requis: 'Non requis', a_faire: 'À organiser', demande: 'Demandé', confirme: 'Confirmé' };
type Item = { status: string; contact?: string; date?: string; note?: string; by?: string; at?: string };

export function checklistFor(encId: string) {
  const r = get<{ items: string; updated_at: string }>('SELECT items, updated_at FROM discharge_checklists WHERE encounter_id = ?', encId);
  const items: Record<string, Item> = r ? JSON.parse(r.items) : {};
  const list = Object.entries(HOME_ITEMS).map(([key, label]) => ({ key, label, ...(items[key] ?? { status: 'non_requis' }) }));
  const pending = list.filter((i) => i.status === 'a_faire' || i.status === 'demande');
  return { items: list, pending: pending.length, ready: pending.length === 0 && list.some((i) => i.status === 'confirme'), updatedAt: r?.updated_at ?? null };
}

export function updateChecklistItem(encId: string, key: string, x: { status: string; contact?: string; date?: string; note?: string }, user: Actor) {
  if (!HOME_ITEMS[key]) throw new Error('Élément inconnu');
  if (!HOME_STATUS[x.status]) throw new Error('Statut inconnu');
  const e = getEncounter(encId);
  if (!e || e.status === 'sorti') throw new Error('Séjour non actif');
  const r = get<{ items: string }>('SELECT items FROM discharge_checklists WHERE encounter_id = ?', encId);
  const items: Record<string, Item> = r ? JSON.parse(r.items) : {};
  items[key] = { status: x.status, contact: x.contact?.slice(0, 200), date: x.date, note: x.note?.slice(0, 300), by: user.display_name, at: now() };
  run('INSERT INTO discharge_checklists(encounter_id, items, updated_at, updated_by) VALUES (?,?,?,?) ON CONFLICT(encounter_id) DO UPDATE SET items = excluded.items, updated_at = excluded.updated_at, updated_by = excluded.updated_by',
    encId, JSON.stringify(items), now(), user.id);
  // Medically fit and waiting for home help: the delay reason is set for the unit (no extra typing).
  const f = forecastFor(encId);
  if (f?.fitAt && !f.delayReason && ['a_faire', 'demande'].includes(x.status)) setDelayReason(encId, 'domicile', `${HOME_ITEMS[key]} : ${HOME_STATUS[x.status].toLowerCase()}`, user.id);
  return checklistFor(encId);
}
