import type { FastifyInstance, FastifyRequest } from 'fastify';
import { get } from './db.ts';
import { audit } from './audit.ts';
import { can, hasCareRelationship, HttpError, requirePerm, requireUser, type User } from './auth.ts';
import { getEncounter } from './modules/encounters.ts';
import * as img from './modules/imaging.ts';
import * as tf from './modules/transfusion.ts';
import * as rec from './modules/reconciliation.ts';
import * as ros from './modules/roster.ts';
import * as rcp from './modules/rcp.ts';
import * as bir from './modules/birth.ts';
import * as eig from './modules/eigs.ts';
import * as dic from './modules/dictation.ts';
import { parisDay, addDays, weekday } from './modules/time.ts';

type Body = Record<string, any>;
const P = (req: FastifyRequest) => req.params as Body;
const B = (req: FastifyRequest) => (req.body ?? {}) as Body;
const trace = (req: FastifyRequest, u: User, action: string, patientId?: string | null, detail?: string) =>
  audit({ actor: u.username, role: u.role, action, patientId: patientId ?? null, detail, ip: req.ip });
/** Clinical access to a stay (care relationship or break-the-glass), the same rule as the record. */
function stay(req: FastifyRequest, perm = 'clinical.read', id = P(req).id) {
  const u = requirePerm(req, perm);
  const e = getEncounter(id);
  if (!e) throw new HttpError(404, 'Séjour introuvable');
  if (!hasCareRelationship(u, e.patientId)) throw new HttpError(403, 'Patient hors de votre équipe de soins');
  return { u, e };
}
const encOf = (table: string, id: string) => {
  const r = get<{ encounter_id: string }>(`SELECT encounter_id FROM ${table} WHERE id = ?`, id);
  if (!r) throw new HttpError(404, 'Élément introuvable');
  return r.encounter_id;
};
const radiologist = (u: User) => u.role === 'medecin' && u.unit === 'IMG';

export function registerPhase3(app: FastifyInstance) {
  /* ---------- Imaging ---------- */
  app.get('/api/imaging/meta', async (req) => { requireUser(req); return { situations: img.SITUATIONS, urgency: img.URGENCY, status: img.STATUS }; });
  app.get('/api/encounters/:id/imaging', async (req) => { const { e } = stay(req); return { requests: img.imagingFor(e.id), context: img.contextFor(e.id) }; });
  app.post('/api/encounters/:id/imaging', async (req) => {
    const { u, e } = stay(req, 'imaging.request');
    const b = B(req);
    const id = img.requestImaging(e.id, { situation: String(b.situation), modality: String(b.modality), urgency: String(b.urgency), question: String(b.question ?? ''), pregnancy: b.pregnancy }, u);
    trace(req, u, 'demande_imagerie', e.patientId, `${b.modality} ${b.situation}`);
    return { id };
  });
  app.get('/api/imaging', async (req) => { const u = requireUser(req); if (!radiologist(u)) throw new HttpError(403, 'Réservé aux radiologues'); return img.imagingWorklist(); });
  app.post('/api/imaging/:id/decide', async (req) => {
    const u = requireUser(req);
    if (!radiologist(u)) throw new HttpError(403, 'Décision réservée au radiologue');
    const b = B(req);
    img.decideImaging(P(req).id, { accept: Boolean(b.accept), protocol: b.protocol, note: b.note, telerad: Boolean(b.telerad) }, u);
    trace(req, u, b.accept ? 'validation_imagerie' : 'refus_imagerie', null, P(req).id);
    return { ok: true };
  });
  app.post('/api/imaging/:id/done', async (req) => { const u = requireUser(req); if (!radiologist(u)) throw new HttpError(403, 'Réservé à l\'imagerie'); img.markDone(P(req).id); return { ok: true }; });
  app.post('/api/imaging/:id/report', async (req) => {
    const u = requireUser(req);
    if (!radiologist(u)) throw new HttpError(403, 'Compte rendu rédigé par le radiologue');
    img.reportImaging(P(req).id, { report: String(B(req).report ?? ''), conclusion: String(B(req).conclusion ?? '') }, u);
    trace(req, u, 'compte_rendu_imagerie', null, P(req).id);
    return { ok: true };
  });
  app.post('/api/imaging/:id/seen', async (req) => { const { u } = stay(req, 'clinical.read', encOf('imaging_requests', P(req).id)); img.acknowledge(P(req).id, u); return { ok: true }; });

  /* ---------- Blood products ---------- */
  app.get('/api/transfusion/meta', async (req) => { requireUser(req); return { products: tf.PRODUCTS, urgency: tf.URGENCY, status: tf.STATUS, bedside: tf.BEDSIDE_CHECKS }; });
  app.get('/api/encounters/:id/blood', async (req) => { const { e } = stay(req); return { orders: tf.ordersFor(e.id), pretransfusion: tf.pretransfusion(e.id) }; });
  app.post('/api/encounters/:id/blood', async (req) => {
    const { u, e } = stay(req, 'blood.prescribe');
    const b = B(req);
    const r = tf.orderBlood(e.id, { products: Array.isArray(b.products) ? b.products.map((p: Body) => ({ type: String(p.type), qty: Number(p.qty) })) : [], indication: String(b.indication ?? ''), urgency: String(b.urgency) }, u);
    trace(req, u, 'commande_psl', e.patientId, String(b.urgency));
    return r;
  });
  const bloodStep = (path: string, perm: string[], fn: (id: string, u: User, b: Body) => unknown, action: string) =>
    app.post(`/api/blood/:id/${path}`, async (req) => {
      const { u, e } = stay(req, 'clinical.read', encOf('blood_orders', P(req).id));
      if (!perm.some((p) => can(u, p))) throw new HttpError(403, 'Étape réservée');
      fn(P(req).id, u, B(req));
      trace(req, u, action, e.patientId, P(req).id);
      return { ok: true };
    });
  bloodStep('deliver', ['blood.handle', 'blood.prescribe'], (id, u) => tf.deliver(id, u), 'delivrance_psl_simulee');
  bloodStep('receive', ['blood.handle'], (id, u) => tf.receive(id, u), 'reception_psl');
  bloodStep('bedside', ['blood.handle'], (id, u, b) => tf.bedside(id, b.checks ?? {}, u), 'controle_ultime_psl');
  bloodStep('trace', ['blood.handle'], (id, u) => tf.trace(id, u), 'tracabilite_psl');
  bloodStep('cancel', ['blood.prescribe'], (id, u) => tf.cancel(id, u), 'annulation_psl');

  /* ---------- Medication reconciliation ---------- */
  app.get('/api/reconciliation/worklist', async (req) => { requirePerm(req, 'reconcile.manage'); return rec.worklist(); });
  app.get('/api/encounters/:id/reconciliation', async (req) => { const { e } = stay(req); return { items: rec.reconciliationsFor(e.id), sources: rec.SOURCES }; });
  app.post('/api/encounters/:id/reconciliation', async (req) => {
    const { u, e } = stay(req, 'reconcile.manage');
    const id = rec.startReconciliation(e.id, B(req).phase === 'sortie' ? 'sortie' : 'entree', u);
    trace(req, u, 'conciliation_ouverture', e.patientId);
    return { id };
  });
  const recOf = (req: FastifyRequest, perm: string) => stay(req, perm, encOf('med_reconciliations', P(req).id));
  app.post('/api/reconciliation/:id/bmo', async (req) => { const { u } = recOf(req, 'reconcile.manage'); rec.updateBmo(P(req).id, B(req), u); return { ok: true }; });
  app.post('/api/reconciliation/:id/decide', async (req) => {
    const { u, e } = recOf(req, 'reconcile.decide');
    rec.decide(P(req).id, String(B(req).key), B(req).decision === 'intentionnelle' ? 'intentionnelle' : 'non_intentionnelle', String(B(req).comment ?? ''), u);
    trace(req, u, 'conciliation_decision', e.patientId, String(B(req).decision));
    return { ok: true };
  });
  app.post('/api/reconciliation/:id/validate', async (req) => {
    const { u, e } = recOf(req, 'reconcile.manage');
    const doc = rec.validateReconciliation(P(req).id, u);
    trace(req, u, 'conciliation_validation', e.patientId);
    return { ok: true, documentId: doc };
  });

  /* ---------- Rosters ---------- */
  const cadre = (req: FastifyRequest) => { const u = requirePerm(req, 'roster.manage'); return u; };
  const monday = () => { let d = parisDay(); while (weekday(d) !== 1) d = addDays(d, -1); return d; };
  app.get('/api/roster', async (req) => {
    const u = cadre(req);
    const q = req.query as Body;
    const unit = u.unit === 'BLOC' ? 'MED' : u.unit ?? String(q.unit ?? 'MED');
    const from = /^\d{4}-\d{2}-\d{2}$/.test(q.from ?? '') ? q.from : monday();
    return { ...ros.roster(unit, from, 14), medical: ros.medicalTime(unit, from) };
  });
  app.post('/api/roster/shift', async (req) => {
    const u = cadre(req);
    const b = B(req);
    const v = ros.violations(String(b.staffId), String(b.day), { day: String(b.day), code: String(b.code) });
    if (v.length && b.force !== true) return { ok: false, violations: v };
    ros.setShift(String(b.staffId), String(b.day), String(b.code));
    trace(req, u, 'modification_planning', null, `${b.day} ${b.code}`);
    return { ok: true, violations: v };
  });
  app.post('/api/roster/absence', async (req) => {
    const u = cadre(req);
    const b = B(req);
    const id = ros.openReplacement({ staffId: String(b.staffId), day: String(b.day), reason: String(b.reason ?? 'maladie') }, u);
    trace(req, u, 'absence_remplacement', null, String(b.day));
    return { id };
  });
  app.post('/api/roster/replacements/:id/next', async (req) => { cadre(req); return { step: ros.advance(P(req).id) }; });
  app.post('/api/roster/replacements/:id/respond', async (req) => { cadre(req); ros.respond(P(req).id, String(B(req).staffId), B(req).answer === 'refuse' ? 'refuse' : 'accepte'); return { ok: true }; });

  /* ---------- RCP / PPS ---------- */
  const oncology = (req: FastifyRequest) => { const u = requireUser(req); if (!can(u, 'rcp.write') && !can(u, 'rcp.register')) throw new HttpError(403, 'Réservé aux médecins et au secrétariat de cancérologie'); return u; };
  app.get('/api/rcp', async (req) => { oncology(req); return { files: rcp.listRcp(), specialties: rcp.SPECIALTIES, required: rcp.REQUIRED, nextMeeting: rcp.nextMeeting() }; });
  app.get('/api/rcp/:id', async (req) => {
    const u = oncology(req);
    const f = rcp.getRcp(P(req).id);
    if (!f) throw new HttpError(404, 'Fiche introuvable');
    if (can(u, 'clinical.read') && !hasCareRelationship(u, f.patientId)) throw new HttpError(403, 'Patient hors de votre équipe de soins');
    trace(req, u, 'consultation_fiche_rcp', f.patientId);
    return f;
  });
  app.post('/api/rcp', async (req) => {
    const u = requirePerm(req, 'rcp.write');
    const b = B(req);
    const e = b.encounterId ? getEncounter(String(b.encounterId)) : null;
    const patientId = e?.patientId ?? String(b.patientId);
    if (!hasCareRelationship(u, patientId)) throw new HttpError(403, 'Patient hors de votre équipe de soins');
    const id = rcp.createRcp(patientId, e?.id ?? null, String(b.specialty), u);
    trace(req, u, 'creation_fiche_rcp', patientId);
    return { id };
  });
  app.patch('/api/rcp/:id', async (req) => { oncology(req); rcp.updateRcp(P(req).id, B(req)); return { ok: true }; });
  app.post('/api/rcp/:id/register', async (req) => { const u = oncology(req); rcp.registerRcp(P(req).id, u); trace(req, u, 'inscription_rcp', null, P(req).id); return { ok: true }; });
  app.post('/api/rcp/:id/decide', async (req) => {
    const u = requirePerm(req, 'rcp.write');
    const b = B(req);
    const r = rcp.decideRcp(P(req).id, { proposal: String(b.proposal ?? ''), type: String(b.type ?? 'standard'), trialProposed: Boolean(b.trialProposed), nextStep: String(b.nextStep ?? ''), participants: String(b.participants ?? '') }, u);
    trace(req, u, 'decision_rcp', null, P(req).id);
    return r;
  });

  /* ---------- Births ---------- */
  const maternity = (req: FastifyRequest) => { const u = requireUser(req); if (!can(u, 'birth.declare') && u.unit !== 'MAT') throw new HttpError(403, 'Réservé à l\'équipe de maternité'); return u; };
  app.get('/api/births', async (req) => { maternity(req); return { births: bir.listBirths(), mothers: bir.mothersInWard(), delivery: bir.DELIVERY }; });
  app.post('/api/births', async (req) => {
    const u = requirePerm(req, 'birth.declare');
    const b = B(req);
    const e = getEncounter(String(b.encounterId));
    if (!e || !hasCareRelationship(u, e.patientId)) throw new HttpError(403, 'Séjour hors de votre équipe');
    const r = bir.declareBirth(e.id, b as never, u);
    trace(req, u, 'declaration_naissance', e.patientId);
    return r;
  });
  app.post('/api/births/:id/screening', async (req) => { const u = requirePerm(req, 'birth.declare'); bir.markScreening(P(req).id, u); trace(req, u, 'depistage_neonatal', null, P(req).id); return { ok: true }; });

  /* ---------- Serious adverse events ---------- */
  app.get('/api/eigs/meta', async (req) => { requireUser(req); return { natures: eig.NATURES, consequences: eig.CONSEQUENCES }; });
  app.get('/api/eigs', async (req) => { requirePerm(req, 'quality.read'); return eig.listEigs(); });
  app.get('/api/encounters/:id/eigs', async (req) => { const { e } = stay(req); return eig.eigsForEncounter(e.id); });
  app.post('/api/encounters/:id/eigs', async (req) => {
    const { u, e } = stay(req, 'eigs.draft');
    const b = B(req);
    const id = await eig.draftEigs(e.id, { nature: String(b.nature), consequence: String(b.consequence), occurredAt: String(b.occurredAt ?? new Date().toISOString()), immediateMeasures: String(b.immediateMeasures ?? '') }, u);
    trace(req, u, 'brouillon_eigs', e.patientId);
    return { id };
  });
  const eigsUser = (req: FastifyRequest) => { const u = requireUser(req); if (!can(u, 'quality.manage') && !can(u, 'eigs.draft')) throw new HttpError(403, 'Réservé'); return u; };
  app.patch('/api/eigs/:id', async (req) => { eigsUser(req); eig.editNarrative(P(req).id, String(B(req).narrative ?? ''), B(req).immediateMeasures); return { ok: true }; });
  app.post('/api/eigs/:id/validate', async (req) => { const u = eigsUser(req); const s = eig.validateEigs(P(req).id, u); trace(req, u, 'validation_eigs', null, P(req).id); return { status: s }; });
  app.post('/api/eigs/:id/part2', async (req) => { const u = requirePerm(req, 'quality.manage'); eig.sendPart2(P(req).id, { analysis: String(B(req).analysis ?? ''), actions: String(B(req).actions ?? '') }, u); trace(req, u, 'eigs_partie2', null, P(req).id); return { ok: true }; });

  /* ---------- Dictation (Voxtral) ---------- */
  app.get('/api/dictation/status', async (req) => { requirePerm(req, 'dictation.use'); return dic.voxtralStatus(); });
  app.get('/api/encounters/:id/dictation', async (req) => { const { u, e } = stay(req, 'dictation.use'); return dic.listDrafts(e.id, u.id); });
  app.post('/api/encounters/:id/dictation', { bodyLimit: 4_400_000 }, async (req) => {
    const { u, e } = stay(req, 'dictation.use');
    if (!can(u, 'clinical.write')) throw new HttpError(403, 'Droit d\'écriture requis');
    const b = B(req);
    const r = await dic.createDraft(e.id, { mode: String(b.mode), audioBase64: b.audioBase64, mime: b.mime, text: b.text, consent: b.consent }, { id: u.id, role: u.role });
    trace(req, u, b.mode === 'ambiant' ? 'transcription_ambiante' : 'dictee', e.patientId, `${r.source}${b.mode === 'ambiant' ? ' — patient informé, absence d\'opposition' : ''}`);
    return r;
  });
  app.post('/api/dictation/:id/validate', async (req) => { const u = requirePerm(req, 'dictation.use'); dic.validateDraft(P(req).id, String(B(req).text ?? ''), u.id); trace(req, u, 'validation_dictee', null, P(req).id); return { ok: true }; });
  app.post('/api/dictation/:id/discard', async (req) => { const u = requirePerm(req, 'dictation.use'); dic.discardDraft(P(req).id, u.id); return { ok: true }; });
}
