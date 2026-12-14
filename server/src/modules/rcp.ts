import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { getEncounter, listClinical } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';
import { closeTasks, createTask } from './tasks.ts';
import { sendExternal, sendMssante } from './national.ts';
import { esc, fmtD, identityBlock, storeDocument } from './documents.ts';
import { addDays, parisDay, weekday } from './time.ts';

/**
 * Oncology: RCP (multidisciplinary meeting) file and PPS (personalised care plan) from one entry.
 * Real process (2.10, INCa): suspicion → announcement consultation → RCP, the file registered in the
 * regional communicating cancer record (DCC) with identity, ICD-10 code, TNM stage and history, trial
 * screening during preparation → opinion distributed within 7 days → treatment-proposal consultation and
 * PPS → GP informed by secure messaging. Evidence: the same summary is typed three times (letter, RCP
 * form, PPS); "chronophage" preparation; incomplete files are postponed (OncoNormandie tracks "fiches
 * incomplètes"); the PPS reached the GP in 42 % of cases in 2018, the RCP report "à peine un sur deux".
 * Here the file is pre-filled from the record, a completeness check runs before registration (no
 * postponed file), the decision is written once and produces the RCP report, the PPS and the GP letter,
 * and the DCC is fed automatically. The decision itself stays with the meeting.
 */
export const SPECIALTIES: Record<string, string> = { digestif: 'Cancers digestifs', thoracique: 'Cancers thoraciques', sein: 'Sénologie', uro: 'Uro-oncologie', hemato: 'Hématologie' };
type Key = 'icd10' | 'tnm' | 'histology' | 'performance' | 'history' | 'question' | 'imaging';
export const REQUIRED: Record<Key, string> = {
  icd10: 'Code CIM-10 de la tumeur', tnm: 'Stade TNM (cT, cN, cM)', histology: 'Histologie (compte rendu d\'anatomopathologie)', performance: 'État général (OMS 0 à 4)',
  history: 'Antécédents et comorbidités', question: 'Question posée à la RCP', imaging: 'Bilan d\'imagerie (date, conclusion)',
};
type Data = Record<Key, string> & { trial: string; decision: { proposal: string; type: string; trialProposed: boolean; nextStep: string; participants: string } | null };
type Row = { id: string; patient_id: string; encounter_id: string | null; specialty: string; data_enc: string; status: string; meeting_day: string | null; created_by: string; created_at: string; registered_at: string | null; decided_by: string | null; decided_at: string | null; pps_doc: string | null; report_doc: string | null; sent_at: string | null };
type Actor = { id: string; display_name: string; rpps?: string | null };
const aad = (id: string) => `rcp_files|${id}|data`;

/** Next meeting of the specialty: Tuesdays in this demo hospital. */
export function nextMeeting(from = parisDay()) {
  let d = addDays(from, 1);
  while (weekday(d) !== 2) d = addDays(d, 1);
  return d;
}

export function createRcp(patientId: string, encounterId: string | null, specialty: string, user: Actor) {
  if (!SPECIALTIES[specialty]) throw new Error('Spécialité inconnue');
  const p = getPatient(patientId);
  if (!p) throw new Error('Patient introuvable');
  const items = listClinical(patientId);
  const notes = items.filter((i) => i.kind === 'note');
  const results = items.filter((i) => i.kind === 'resultat');
  const pick = (re: RegExp) => results.filter((r) => re.test(String(r.data.label))).map((r) => `${r.data.label} (${fmtD(r.createdAt)}) : ${r.data.value}`).join(' ; ');
  // Pre-filled from the record: no third copy of the same summary.
  const data: Data = {
    icd10: '', tnm: '', performance: '', question: '',
    histology: pick(/anapath|histolog|biopsie/i), imaging: pick(/scanner|tdm|irm|tep|imagerie|coloscopie/i),
    history: [...items.filter((i) => i.kind === 'diagnostic').map((d) => String(d.data.label)), ...items.filter((i) => i.kind === 'allergie').map((a) => `allergie : ${a.data.substance}`)].join(' ; '),
    trial: '', decision: null,
  };
  void notes;
  const id = crypto.randomUUID();
  run('INSERT INTO rcp_files(id, patient_id, encounter_id, specialty, data_enc, status, created_by, created_at) VALUES (?,?,?,?,?,?,?,?)', id, patientId, encounterId, specialty, sealJson(data, aad(id)), 'brouillon', user.id, now());
  return id;
}

const load = (id: string) => { const r = get<Row>('SELECT * FROM rcp_files WHERE id = ?', id); if (!r) throw new Error('Fiche RCP introuvable'); return { r, d: openJson<Data>(r.data_enc, aad(id)) }; };

export function updateRcp(id: string, patch: Partial<Record<keyof typeof REQUIRED | 'trial', string>>) {
  const { r, d } = load(id);
  if (r.status !== 'brouillon') throw new Error('Fiche déjà inscrite');
  for (const k of [...Object.keys(REQUIRED), 'trial'] as (keyof Data)[]) if (typeof patch[k as keyof typeof patch] === 'string') (d as any)[k] = String(patch[k as keyof typeof patch]).slice(0, 1500);
  run('UPDATE rcp_files SET data_enc = ? WHERE id = ?', sealJson(d, aad(id)), id);
}

export const missing = (d: Data) => Object.entries(REQUIRED).filter(([k]) => !String((d as any)[k] ?? '').trim()).map(([, l]) => l);

/** Completeness check before registration: an incomplete file is not registered (no postponement). */
export function registerRcp(id: string, user: Actor) {
  const { r, d } = load(id);
  if (r.status !== 'brouillon') throw new Error('Fiche déjà inscrite');
  const m = missing(d);
  if (m.length) throw new Error(`Fiche incomplète, non inscrite : ${m.join(', ')}`);
  const day = nextMeeting();
  run("UPDATE rcp_files SET status = 'inscrite', meeting_day = ?, registered_at = ? WHERE id = ?", day, now(), id);
  sendExternal('dcc', `Fiche RCP ${SPECIALTIES[r.specialty]} inscrite pour le ${day} (identité, CIM-10 ${d.icd10}, TNM ${d.tnm})`, 'DCC régional — réseau régional de cancérologie', id);
  createTask({ kind: 'rcp_decision', role: 'medecin', unit: getEncounter(r.encounter_id ?? '')?.unit ?? null, priority: 'normale', patientId: r.patient_id, encounterId: r.encounter_id, ref: id, by: user.id,
    title: `RCP du ${day} : saisir la proposition de la réunion`, detail: 'Une seule saisie : compte rendu de RCP, PPS et courrier au médecin traitant en découlent.' });
}

/** The meeting's proposal, written once: RCP report, PPS and GP letter are generated from it. */
export function decideRcp(id: string, x: { proposal: string; type: string; trialProposed?: boolean; nextStep: string; participants: string }, user: Actor) {
  const { r, d } = load(id);
  if (r.status !== 'inscrite') throw new Error('La fiche doit être inscrite');
  if (x.proposal.trim().length < 10 || !x.nextStep.trim()) throw new Error('Proposition et prochaine étape obligatoires');
  if (x.participants.split(/[,;]/).filter((s) => s.trim()).length < 3) throw new Error('Au moins trois spécialités présentes (pluridisciplinarité)');
  d.decision = { proposal: x.proposal.trim(), type: x.type || 'standard', trialProposed: Boolean(x.trialProposed), nextStep: x.nextStep.trim(), participants: x.participants.trim() };
  const p = getPatient(r.patient_id)!;
  const author = { id: user.id, name: user.display_name };
  const head = `${identityBlock(p)}<table class="kv"><tr><th>Réunion</th><td>${esc(SPECIALTIES[r.specialty])}, ${fmtD(r.meeting_day)}</td><th>Participants</th><td>${esc(d.decision.participants)}</td></tr>
    <tr><th>CIM-10</th><td>${esc(d.icd10)}</td><th>TNM</th><td>${esc(d.tnm)}</td></tr><tr><th>Histologie</th><td colspan="3">${esc(d.histology)}</td></tr><tr><th>OMS</th><td>${esc(d.performance)}</td><th>Essai clinique</th><td>${d.decision.trialProposed ? `proposé${d.trial ? ` (${esc(d.trial)})` : ''}` : 'non'}</td></tr></table>`;
  const report = storeDocument({ patientId: r.patient_id, encounterId: r.encounter_id, template: 'fiche_rcp', title: 'Compte rendu de RCP', status: 'valide', author,
    inner: `<h2>Compte rendu de réunion de concertation pluridisciplinaire</h2>${head}<h3>Question posée</h3><p>${esc(d.question)}</p><h3>Proposition thérapeutique (${esc(d.decision.type)})</h3><p>${esc(d.decision.proposal)}</p><p class="sig">Dr ${esc(user.display_name)}, pour la RCP</p>` });
  const pps = storeDocument({ patientId: r.patient_id, encounterId: r.encounter_id, template: 'pps', title: 'Programme personnalisé de soins (PPS)', status: 'brouillon', author,
    inner: `<h2>Programme personnalisé de soins</h2><p class="ref">Remis au patient lors de la consultation de proposition thérapeutique ; copie au médecin traitant</p>${identityBlock(p, false)}
      <h3>Proposition retenue en RCP le ${fmtD(r.meeting_day)}</h3><p>${esc(d.decision.proposal)}</p><h3>Prochaine étape</h3><p>${esc(d.decision.nextStep)}</p>
      <h3>Vos contacts</h3><p>Infirmier(ère) de coordination en cancérologie, secrétariat d'oncologie : 01 00 00 00 00. Soins de support (douleur, nutrition, soutien psychologique, social) proposés à chaque étape.</p>
      <p class="sig">Dr ${esc(user.display_name)}</p>` });
  run("UPDATE rcp_files SET status = 'discutee', data_enc = ?, decided_by = ?, decided_at = ?, report_doc = ?, pps_doc = ? WHERE id = ?", sealJson(d, aad(id)), user.id, now(), report, pps, id);
  sendExternal('dcc', `Avis de RCP enregistré (${d.decision.type})`, 'DCC régional — réseau régional de cancérologie', id);
  if (p.identity.gp?.mssante) { sendMssante(p.identity.gp.mssante, `Compte rendu de RCP — ${p.ipp}`, report); run('UPDATE rcp_files SET sent_at = ? WHERE id = ?', now(), id); }
  closeTasks('rcp_decision', id, user.id);
  createTask({ kind: 'rcp_pps', role: 'medecin', unit: getEncounter(r.encounter_id ?? '')?.unit ?? null, priority: 'normale', patientId: r.patient_id, encounterId: r.encounter_id, ref: pps, by: user.id,
    title: `Remettre le PPS à ${displayName(p.identity)}`, detail: 'Le PPS est prêt : à relire et valider lors de la consultation d\'annonce de la proposition.' });
  return { report, pps };
}

export function rcpView(r: Row) {
  const d = openJson<Data>(r.data_enc, aad(r.id));
  const p = getPatient(r.patient_id);
  const days = r.registered_at && r.sent_at ? Math.round((Date.parse(r.sent_at) - Date.parse(r.meeting_day ?? r.registered_at)) / 86_400_000) : null;
  return { id: r.id, patientId: r.patient_id, encounterId: r.encounter_id, patientName: p ? displayName(p.identity) : '?', specialty: r.specialty, specialtyLabel: SPECIALTIES[r.specialty], status: r.status, meetingDay: r.meeting_day, createdAt: r.created_at, registeredAt: r.registered_at, decidedAt: r.decided_at, sentAt: r.sent_at, ppsDoc: r.pps_doc, reportDoc: r.report_doc, data: d, missing: missing(d), daysToGp: days };
}
export const listRcp = () => all<Row>('SELECT * FROM rcp_files ORDER BY created_at DESC').map(rcpView);
export const getRcp = (id: string) => { const r = get<Row>('SELECT * FROM rcp_files WHERE id = ?', id); return r ? rcpView(r) : null; };
