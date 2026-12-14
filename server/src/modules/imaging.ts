import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { addClinical, getEncounter, listClinical } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';
import { closeTasks, createTask } from './tasks.ts';
import { sendExternal } from './national.ts';
import { parisHour } from './time.ts';

/**
 * Structured imaging requests and single entry for teleradiology.
 * Real process (2.5): request (electronic in only ~53 % of establishments, context often missing) →
 * radiologist validation and protocol → scheduling, and for a remote radiologist the request is re-entered
 * on the teleradiology platform → contraindication checks (creatinine, allergy, pregnancy) → acquisition →
 * report → distribution. Evidence: validation "souvent réduite, voire absente" because contacting the
 * requester is "chronophage" (IGAS/IGF 2024); teleradiology "surcouche logicielle" with double coding and
 * report retrieval, 96 % coordinate through several channels (ASNR 2025). What works: CHU Rennes
 * "Filière SAS imagerie", a structured form covering nine clinical situations.
 * Here the request is structured by clinical situation, the context the radiologist needs is pulled from
 * the record (never typed), the radiologist decides (no automated appropriateness decision: MDR risk), the
 * teleradiology request is generated once from the same object, and the report comes back into the record.
 */
export const SITUATIONS: Record<string, { label: string; modalities: string[]; contrast: boolean }> = {
  tc: { label: 'Traumatisme crânien (anticoagulant, signe de gravité)', modalities: ['TDM'], contrast: false },
  avc: { label: 'Suspicion d\'AVC, déficit neurologique aigu', modalities: ['IRM', 'TDM'], contrast: true },
  ep: { label: 'Suspicion d\'embolie pulmonaire', modalities: ['TDM'], contrast: true },
  aorte: { label: 'Douleur thoracique, suspicion de dissection aortique', modalities: ['TDM'], contrast: true },
  abdo: { label: 'Douleur abdominale aiguë', modalities: ['TDM', 'Échographie'], contrast: true },
  colique: { label: 'Colique néphrétique', modalities: ['TDM', 'Échographie'], contrast: false },
  rachis: { label: 'Traumatisme du rachis', modalities: ['TDM', 'IRM'], contrast: false },
  lombalgie: { label: 'Lombalgie avec signe neurologique', modalities: ['IRM'], contrast: false },
  infection: { label: 'Recherche d\'un foyer infectieux profond', modalities: ['TDM'], contrast: true },
};
export const URGENCY: Record<string, string> = { urgente: 'Urgente (dans l\'heure)', jour: 'Dans la journée', programmee: 'Programmée' };
export const STATUS: Record<string, string> = { demandee: 'À valider par le radiologue', validee: 'Validée', refusee: 'Refusée / réorientée', realisee: 'Réalisée', cr_disponible: 'Compte rendu disponible' };
const ANTICOAGULANTS = ['apixaban', 'rivaroxaban', 'dabigatran', 'edoxaban', 'warfarine', 'fluindione', 'héparine', 'heparine', 'enoxaparine', 'énoxaparine', 'lovenox', 'tinzaparine'];

type Context = { creatinine: { value: string; at: string } | null; contrastAllergy: string | null; allergies: string[]; anticoagulant: string | null; pregnancy: string; age: number; sex: string };
type Data = { question: string; context: Context; pregnancy: string; protocol: string | null; decisionNote: string | null; report: string | null; conclusion: string | null; requestedByName: string; radiologistName: string | null };
type Row = { id: string; encounter_id: string; patient_id: string; situation: string; modality: string; urgency: string; data_enc: string; status: string; requested_by: string; requested_at: string; radiologist_id: string | null; decided_at: string | null; telerad: number; telerad_sent_at: string | null; done_at: string | null; report_at: string | null; seen_at: string | null };
type Actor = { id: string; display_name: string };
const aad = (id: string) => `imaging_requests|${id}|data`;

/** Context the radiologist needs, read from the record: never typed by the requester. */
export function contextFor(encId: string): Context {
  const e = getEncounter(encId)!;
  const p = getPatient(e.patientId)!;
  const items = listClinical(e.patientId, encId);
  const creat = items.filter((i) => i.kind === 'resultat' && /cr[ée]at/i.test(String(i.data.label))).at(-1);
  const allergies = items.filter((i) => i.kind === 'allergie').map((a) => String(a.data.substance));
  const contrast = allergies.find((a) => /iod|contraste|gadolin/i.test(a)) ?? null;
  const meds = items.filter((i) => i.kind === 'traitement').map((m) => String(m.data.name).toLowerCase());
  const ac = meds.find((m) => ANTICOAGULANTS.some((a) => m.includes(a))) ?? null;
  const age = Math.floor((Date.now() - Date.parse(p.identity.birthDate)) / 31_557_600_000);
  return {
    creatinine: creat ? { value: String(creat.data.value), at: creat.createdAt } : null, contrastAllergy: contrast, allergies,
    anticoagulant: ac, pregnancy: p.identity.sex === 'F' && age >= 12 && age <= 55 ? 'a_renseigner' : 'non_applicable', age, sex: p.identity.sex,
  };
}

/** Points the radiologist must see; information only, the decision stays human. */
export function warnings(situation: string, modality: string, ctx: Context, pregnancy: string) {
  const s = SITUATIONS[situation];
  const w: string[] = [];
  const contrast = s?.contrast && modality !== 'Échographie';
  if (contrast && !ctx.creatinine) w.push('Créatinine non disponible dans le dossier : à prélever ou à justifier si l\'injection est envisagée.');
  if (contrast && ctx.creatinine && Date.now() - Date.parse(ctx.creatinine.at) > 7 * 86_400_000) w.push('Créatinine de plus de 7 jours.');
  if (ctx.contrastAllergy) w.push(`Allergie notée : ${ctx.contrastAllergy}.`);
  if (ctx.pregnancy !== 'non_applicable' && pregnancy === 'inconnu' && modality !== 'Échographie' && modality !== 'IRM') w.push('Grossesse non exclue chez une patiente en âge de procréer (examen irradiant).');
  if (ctx.anticoagulant && situation === 'tc') w.push(`Patient sous anticoagulant (${ctx.anticoagulant}).`);
  return w;
}

export function requestImaging(encId: string, x: { situation: string; modality: string; urgency: string; question: string; pregnancy?: string }, user: Actor) {
  const s = SITUATIONS[x.situation];
  if (!s) throw new Error('Choisissez une situation clinique');
  if (!s.modalities.includes(x.modality)) throw new Error('Modalité non prévue pour cette situation');
  if (!URGENCY[x.urgency]) throw new Error('Urgence inconnue');
  if ((x.question ?? '').trim().length < 10) throw new Error('Question clinique obligatoire (ce que l\'examen doit trancher)');
  const e = getEncounter(encId);
  if (!e || e.status === 'sorti') throw new Error('Séjour non actif');
  const ctx = contextFor(encId);
  const pregnancy = ctx.pregnancy === 'non_applicable' ? 'non_applicable' : ['non', 'oui', 'inconnu'].includes(x.pregnancy ?? '') ? x.pregnancy! : '';
  if (!pregnancy) throw new Error('Statut de grossesse à renseigner (patiente en âge de procréer)');
  const id = crypto.randomUUID();
  const data: Data = { question: x.question.trim(), context: ctx, pregnancy, protocol: null, decisionNote: null, report: null, conclusion: null, requestedByName: user.display_name, radiologistName: null };
  run('INSERT INTO imaging_requests(id, encounter_id, patient_id, situation, modality, urgency, data_enc, status, requested_by, requested_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    id, encId, e.patientId, x.situation, x.modality, x.urgency, sealJson(data, aad(id)), 'demandee', user.id, now());
  const p = getPatient(e.patientId)!;
  createTask({ kind: 'imagerie_validation', role: 'medecin', unit: 'IMG', priority: x.urgency === 'urgente' ? 'urgente' : 'haute', patientId: e.patientId, encounterId: encId, ref: id, by: user.id,
    title: `${x.modality} à valider : ${displayName(p.identity)} (${s.label})`, detail: `Demandé par ${user.display_name} (${e.unit}). ${x.question.trim()}` });
  return id;
}

/** Radiologist's decision: protocol (and teleradiology if needed) or refusal / alternative. */
export function decideImaging(id: string, x: { accept: boolean; protocol?: string; note?: string; telerad?: boolean }, user: Actor) {
  const r = get<Row>('SELECT * FROM imaging_requests WHERE id = ?', id);
  if (!r || r.status !== 'demandee') throw new Error('Demande déjà traitée');
  const d = openJson<Data>(r.data_enc, aad(id));
  d.radiologistName = user.display_name;
  d.decisionNote = x.note?.trim() || null;
  if (!x.accept) {
    if (!d.decisionNote) throw new Error('Motif ou alternative à indiquer au demandeur');
    run("UPDATE imaging_requests SET status = 'refusee', data_enc = ?, radiologist_id = ?, decided_at = ? WHERE id = ?", sealJson(d, aad(id)), user.id, now(), id);
    createTask({ kind: 'imagerie_refus', role: 'medecin', unit: getEncounter(r.encounter_id)?.unit ?? null, priority: 'haute', patientId: r.patient_id, encounterId: r.encounter_id, ref: id, by: user.id,
      title: `Demande de ${r.modality} réorientée par le radiologue`, detail: d.decisionNote });
  } else {
    if (!x.protocol?.trim()) throw new Error('Protocole à préciser');
    d.protocol = x.protocol.trim();
    run("UPDATE imaging_requests SET status = 'validee', data_enc = ?, radiologist_id = ?, decided_at = ?, telerad = ? WHERE id = ?", sealJson(d, aad(id)), user.id, now(), x.telerad ? 1 : 0, id);
    // One request object, sent once to the teleradiology platform with its context: no re-entry.
    if (x.telerad) {
      sendExternal('teleradiologie', `Demande ${r.modality} transmise avec son contexte (question, créatinine, allergies, grossesse, protocole) — aucune ressaisie`, 'Plateforme de téléradiologie', id);
      run('UPDATE imaging_requests SET telerad_sent_at = ? WHERE id = ?', now(), id);
    }
  }
  closeTasks('imagerie_validation', id, user.id);
}

export function markDone(id: string) {
  run("UPDATE imaging_requests SET status = 'realisee', done_at = ? WHERE id = ? AND status = 'validee'", now(), id);
}

/** Report written once by the radiologist (local or remote); it comes back into the record. */
export function reportImaging(id: string, x: { report: string; conclusion: string }, user: Actor) {
  const r = get<Row>('SELECT * FROM imaging_requests WHERE id = ?', id);
  if (!r || !['validee', 'realisee'].includes(r.status)) throw new Error('Examen non réalisé');
  if (!x.conclusion?.trim()) throw new Error('Conclusion obligatoire');
  const d = openJson<Data>(r.data_enc, aad(id));
  d.report = x.report?.trim() ?? ''; d.conclusion = x.conclusion.trim(); d.radiologistName = d.radiologistName ?? user.display_name;
  run("UPDATE imaging_requests SET status = 'cr_disponible', data_enc = ?, done_at = COALESCE(done_at, ?), report_at = ? WHERE id = ?", sealJson(d, aad(id)), now(), now(), id);
  addClinical(r.patient_id, r.encounter_id, 'resultat', { label: `${r.modality} — ${SITUATIONS[r.situation].label}`, value: d.conclusion, comment: `Compte rendu du Dr ${d.radiologistName}${r.telerad ? ' (téléradiologie)' : ''}` }, { id: user.id, role: 'Radiologue' });
  const p = getPatient(r.patient_id);
  createTask({ kind: 'imagerie_cr', role: 'medecin', unit: getEncounter(r.encounter_id)?.unit ?? null, priority: r.urgency === 'urgente' ? 'urgente' : 'haute', patientId: r.patient_id, encounterId: r.encounter_id, ref: id, by: user.id,
    title: `Compte rendu disponible : ${r.modality} ${p ? displayName(p.identity) : ''}`, detail: `Conclusion : ${d.conclusion}` });
}

/** The requester acknowledges the result (the "result available → result seen" delay is measured). */
export function acknowledge(id: string, user: Actor) {
  run("UPDATE imaging_requests SET seen_at = COALESCE(seen_at, ?) WHERE id = ? AND status = 'cr_disponible'", now(), id);
  closeTasks('imagerie_cr', id, user.id);
}

export function imagingView(r: Row) {
  const d = openJson<Data>(r.data_enc, aad(r.id));
  const p = getPatient(r.patient_id);
  return {
    id: r.id, encounterId: r.encounter_id, patientId: r.patient_id, patientName: p ? displayName(p.identity) : '?', unit: getEncounter(r.encounter_id)?.unit ?? null,
    situation: r.situation, situationLabel: SITUATIONS[r.situation]?.label, modality: r.modality, urgency: r.urgency, urgencyLabel: URGENCY[r.urgency], status: r.status, statusLabel: STATUS[r.status],
    ...d, warnings: warnings(r.situation, r.modality, d.context, d.pregnancy), telerad: Boolean(r.telerad), teleradSentAt: r.telerad_sent_at,
    requestedAt: r.requested_at, decidedAt: r.decided_at, doneAt: r.done_at, reportAt: r.report_at, seenAt: r.seen_at,
    suggestedTelerad: parisHour(new Date()) >= 20 || parisHour(new Date()) < 8,
  };
}
export const imagingFor = (encId: string) => all<Row>('SELECT * FROM imaging_requests WHERE encounter_id = ? ORDER BY requested_at DESC', encId).map(imagingView);
export const imagingWorklist = () => all<Row>("SELECT * FROM imaging_requests WHERE status IN ('demandee','validee','realisee') OR report_at > ? ORDER BY CASE urgency WHEN 'urgente' THEN 0 WHEN 'jour' THEN 1 ELSE 2 END, requested_at", new Date(Date.now() - 86_400_000).toISOString()).map(imagingView);
