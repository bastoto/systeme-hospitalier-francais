import type { FastifyInstance, FastifyRequest } from 'fastify';
import { all, get } from './db.ts';
import { emit } from './events.ts';
import { audit, verifyChain } from './audit.ts';
import {
  ROLES, COOKIE, can, createSession, destroySession, grantBreakGlass, hasCareRelationship, HttpError, listUsersForDemo,
  loginAllowed, loginFailed, loginSucceeded, requireClinicalAccess, requirePerm, requireUser, verifyPassword, type User,
} from './auth.ts';
import { config } from './config.ts';
import { keyringInfo } from './crypto/keys.ts';
import { createPatient, displayName, findDuplicates, getPatient, mergePatients, searchPatients, updatePatient, type Identity, type Patient } from './modules/identity.ts';
import { cdriLookup, demoCards, insiSearch, readCarteVitale } from './modules/national.ts';
import { getCoverage, saveCoverage, type Coverage } from './modules/coverage.ts';
import { activeEncounter, addClinical, assignBed, createEncounter, discharge, getEncounter, listClinical, listUnitEncounters, patientEncounters, planDischarge, retireClinical, triage, type DischargePlan } from './modules/encounters.ts';
import { generateDocument, getDocument, listDocuments, templatesFor, updateSynthesis, validateDocument, type Synthesis } from './modules/documents.ts';
import { cancelBedRequest, createBedRequest, onInstalled, bedRequestForEncounter, refuseBedRequest } from './modules/bedrequests.ts';
import { onTriage, trackingFor } from './modules/edtracking.ts';
import { forecastFor } from './modules/dischargeforecast.ts';
import { sweepAll } from './api-phase1.ts';
import { canPlace, canRequest, capacityByUnit, getBed, listBeds, listRooms, publishCapacityToRor, setBedStatus, setCapacity, turnaroundMinutes, type BedStatus } from './modules/beds.ts';
import { confirmPairing, ingestDeviceEvent, listDevices, pairRequest, pairStatus, unpair } from './modules/devices.ts';
import { simCollectSecret, simForget, simList, simPowerOn, simPress, simZone } from './modules/simulator.ts';
import { closeTasks, completeTask, createTask, listTasks, taskCounts } from './modules/tasks.ts';
import { aiStatus, checkSynthesis, draftDischargeSynthesis, extractIdentity } from './modules/ai.ts';
import { countReuse } from './workflows.ts';

type Body = Record<string, any>;
const author = (u: User) => ({ id: u.id, name: u.display_name, rpps: u.rpps });
const CLINICAL_DOCS = ['lettre_liaison', 'transport', 'arret_travail', 'demande_smr', 'ordonnance_sortie', 'demande_had', 'pps', 'fiche_rcp', 'conciliation', 'certificat_accouchement', 'cs8_naissance', 'carte_depistage'];

function summary(p: Patient) {
  const enc = activeEncounter(p.id);
  return {
    id: p.id, ipp: p.ipp, name: displayName(p.identity), birthName: p.identity.birthName, givenNames: p.identity.givenNames,
    birthDate: p.identity.birthDate, sex: p.identity.sex, status: p.status,
    activeEncounter: enc ? { id: enc.id, unit: enc.unit, status: enc.status, kind: enc.kind } : null,
  };
}

function mustPatient(id: string) {
  const p = getPatient(id);
  if (!p) throw new HttpError(404, 'Patient introuvable');
  if (p.mergedInto) throw new HttpError(409, `Identité fusionnée dans un autre dossier`);
  return p;
}

function trace(req: FastifyRequest, u: User, action: string, patientId?: string | null, detail?: string) {
  audit({ actor: u.username, role: u.role, action, patientId: patientId ?? null, detail, ip: req.ip });
}

function canReadDocument(u: User, template: string, patientId: string) {
  if (CLINICAL_DOCS.includes(template)) return can(u, 'document.clinical') || (can(u, 'clinical.read') && hasCareRelationship(u, patientId));
  return can(u, 'patient.read');
}

export function registerApi(app: FastifyInstance) {
  /* ---------- Authentication ---------- */
  app.get('/api/demo-users', async () => listUsersForDemo());

  app.post('/api/login', async (req, reply) => {
    const { username, password } = (req.body ?? {}) as Body;
    const key = `${req.ip}:${String(username).toLowerCase()}`;
    if (!loginAllowed(key)) throw new HttpError(429, 'Trop de tentatives. Réessayez plus tard.');
    const u = get<User & { password_hash: string }>('SELECT * FROM users WHERE username = ? AND active = 1', String(username ?? ''));
    if (!u || !verifyPassword(String(password ?? ''), u.password_hash)) {
      loginFailed(key);
      audit({ actor: String(username ?? '?'), action: 'connexion', outcome: 'refuse', ip: req.ip });
      throw new HttpError(401, 'Identifiants incorrects');
    }
    loginSucceeded(key);
    const token = createSession(u.id, req.ip);
    audit({ actor: u.username, role: u.role, action: 'connexion', ip: req.ip });
    reply.setCookie(COOKIE, token, { path: '/', httpOnly: true, sameSite: 'strict', secure: config.production });
    return { ok: true };
  });

  app.post('/api/logout', async (req, reply) => {
    const t = req.cookies[COOKIE];
    if (t) destroySession(t);
    if (req.user) audit({ actor: req.user.username, role: req.user.role, action: 'deconnexion', ip: req.ip });
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/me', async (req) => {
    const u = requireUser(req);
    return { ...u, roleLabel: ROLES[u.role].label, perms: ROLES[u.role].perms, hospital: config.hospital.name };
  });

  /* ---------- Patients and identity ---------- */
  app.get('/api/patients', async (req) => {
    const u = requirePerm(req, 'patient.read');
    const q = req.query as Body;
    const list = searchPatients({ name: q.name || undefined, birthDate: q.birthDate || undefined, ins: q.ins || undefined, ipp: q.ipp || undefined });
    trace(req, u, 'recherche_patient', null, `${list.length} résultat(s)`);
    return list.map(summary);
  });

  app.post('/api/patients/check-duplicates', async (req) => {
    requirePerm(req, 'patient.write');
    const i = (req.body as Body).identity as Identity;
    if (!i?.birthName || !i?.birthDate) return [];
    return findDuplicates({ ...i, provenance: {} }).map((d) => ({ ...summary(d.patient), score: d.score, reasons: d.reasons }));
  });

  app.post('/api/patients', async (req) => {
    const u = requirePerm(req, 'patient.write');
    const b = req.body as Body;
    const p = createPatient(b.identity, u.username, b.source ?? 'saisie');
    trace(req, u, 'creation_identite', p.id, p.status);
    const runs = await emit('patient.saved', { id: p.id }, u.username);
    return { patient: summary(p), runs };
  });

  app.get('/api/patients/:id', async (req) => {
    const u = requirePerm(req, 'patient.read');
    const p = mustPatient((req.params as Body).id);
    trace(req, u, 'consultation_dossier_administratif', p.id);
    return {
      ...summary(p), identity: p.identity, createdAt: p.createdAt, updatedAt: p.updatedAt,
      coverage: getCoverage(p.id), encounters: patientEncounters(p.id).map((e) => ({ id: e.id, kind: e.kind, status: e.status, unit: e.unit, arrivalAt: e.arrivalAt, dischargedAt: e.dischargedAt, reason: e.data.reason })),
      documents: listDocuments(p.id), clinicalAccess: can(u, 'clinical.read') && hasCareRelationship(u, p.id),
    };
  });

  app.patch('/api/patients/:id', async (req) => {
    const u = requirePerm(req, 'patient.write');
    const b = req.body as Body;
    const p = updatePatient(mustPatient((req.params as Body).id).id, b.patch ?? {}, u.username, b.source ?? 'saisie');
    trace(req, u, 'modification_identite', p.id, Object.keys(b.patch ?? {}).join(','));
    const runs = await emit('patient.saved', { id: p.id }, u.username);
    return { patient: summary(p), runs };
  });

  app.post('/api/patients/:id/insi', async (req) => {
    const u = requirePerm(req, 'patient.write');
    const p = mustPatient((req.params as Body).id);
    const r = insiSearch({ birthName: p.identity.birthName, firstGivenName: p.identity.givenNames.split(' ')[0], sex: p.identity.sex, birthDate: p.identity.birthDate, birthPlaceCode: p.identity.birthPlaceCode });
    trace(req, u, 'appel_insi', p.id, r.found ? 'trouvée' : r.reason);
    if (!r.found) return { found: false, reason: r.reason };
    // RNIV: the reference traits returned by INSi replace the local traits as-is.
    const updated = updatePatient(p.id, { ...r.traits, ins: { ...r.ins, retrievedAt: new Date().toISOString() } }, u.username, 'insi');
    const runs = await emit('patient.saved', { id: p.id }, u.username);
    return { found: true, status: updated.status, runs };
  });

  app.post('/api/patients/:id/id-document', async (req) => {
    const u = requirePerm(req, 'patient.write');
    const p = mustPatient((req.params as Body).id);
    const type = (req.body as Body).type;
    if (!['CNI', 'passeport', 'titre_sejour', 'acte_naissance', 'livret_famille'].includes(type)) throw new HttpError(400, 'Type de pièce inconnu');
    const updated = updatePatient(p.id, { idDocument: { type, checkedBy: u.display_name, checkedAt: new Date().toISOString() } }, u.username, 'piece_identite');
    trace(req, u, 'controle_piece_identite', p.id, type);
    return { status: updated.status };
  });

  app.post('/api/patients/merge', async (req) => {
    const u = requirePerm(req, 'patient.merge');
    const { keepId, dupId } = req.body as Body;
    mustPatient(keepId); mustPatient(dupId);
    if (activeEncounter(keepId) && activeEncounter(dupId)) throw new HttpError(409, 'Deux séjours en cours : clôturer l\'un avant fusion');
    mergePatients(keepId, dupId);
    trace(req, u, 'fusion_identites', keepId, `doublon fusionné ${dupId}`);
    for (const t of all<{ id: string }>("SELECT id FROM tasks WHERE kind = 'doublon' AND status = 'a_faire' AND ref LIKE ?", `%${dupId}%`)) completeTask(t.id, u.username);
    await emit('patient.saved', { id: keepId }, u.username);
    return { ok: true };
  });

  app.post('/api/patients/:id/break-glass', async (req) => {
    const u = requireUser(req);
    if (!can(u, 'clinical.read')) throw new HttpError(403, 'Rôle sans accès aux données cliniques');
    const reason = String((req.body as Body).reason ?? '').trim();
    if (reason.length < 10) throw new HttpError(400, 'Motif obligatoire (10 caractères minimum)');
    const p = mustPatient((req.params as Body).id);
    grantBreakGlass(u, p.id, reason, req.ip);
    return { ok: true, expiresInMinutes: 60 };
  });

  /* ---------- National services (simulated) and coverage ---------- */
  app.get('/api/national/cards', async (req) => { requirePerm(req, 'patient.write'); return demoCards(); });

  app.post('/api/national/carte-vitale', async (req) => {
    const u = requirePerm(req, 'patient.write');
    const r = readCarteVitale(String((req.body as Body).cardId));
    if (!r) throw new HttpError(404, 'Carte illisible');
    trace(req, u, 'lecture_carte_vitale');
    return r;
  });

  app.post('/api/patients/:id/coverage', async (req) => {
    const u = requirePerm(req, 'coverage.write');
    const p = mustPatient((req.params as Body).id);
    const b = req.body as Body;
    let cov: Coverage = { amo: b.amo, amc: b.amc ?? null, accidentTravail: b.accidentTravail ?? null };
    if (b.useCdri) {
      if (!p.identity.ins) throw new HttpError(400, 'CDRi nécessite le NIR / INS du patient');
      const r = cdriLookup(p.identity.ins.matricule);
      if (!r) throw new HttpError(404, 'Aucun droit trouvé');
      cov = { ...cov, amo: r.amo, amc: cov.amc ?? r.amc };
    }
    const res = saveCoverage(p, cov);
    trace(req, u, 'controle_droits', p.id, res.status);
    const runs = await emit('coverage.checked', { patientId: p.id }, u.username);
    return { ...res, runs };
  });

  app.post('/api/assist/extract-identity', async (req) => {
    const u = requirePerm(req, 'patient.write');
    const text = String((req.body as Body).text ?? '');
    if (text.length > 10_000) throw new HttpError(413, 'Texte trop long');
    const r = await extractIdentity(text);
    trace(req, u, 'saisie_assistee', null, r.mode);
    return r;
  });

  /* ---------- Encounters ---------- */
  app.get('/api/units', async (req) => { requireUser(req); return all('SELECT * FROM units ORDER BY code'); });

  app.get('/api/encounters', async (req) => {
    requirePerm(req, 'patient.read');
    const q = req.query as Body;
    sweepAll();
    return listUnitEncounters(q.unit || undefined, q.all === '1').map((e) => ({ ...e, data: { reason: e.data.reason, triage: e.data.triage ? { level: e.data.triage.level, at: e.data.triage.at } : undefined, dischargePlan: e.data.dischargePlan }, tracking: trackingFor(e.id), bedRequest: bedRequestForEncounter(e.id), forecast: forecastFor(e.id) }));
  });

  app.post('/api/encounters', async (req) => {
    const u = requirePerm(req, 'encounter.create');
    const b = req.body as Body;
    const p = mustPatient(b.patientId);
    if (!String(b.reason ?? '').trim()) throw new HttpError(400, 'Motif obligatoire');
    const e = createEncounter(p.id, b.kind ?? 'urgence', b.unit ?? 'URG', { reason: b.reason, arrivalMode: b.arrivalMode, referredBy: b.referredBy, workAccident: b.workAccident ?? null }, u.username);
    trace(req, u, 'admission', p.id, `${e.kind} ${e.unit}`);
    const runs = await emit('encounter.created', { id: e.id }, u.username);
    return { encounter: { id: e.id }, runs };
  });

  app.get('/api/encounters/:id', async (req) => {
    const u = requirePerm(req, 'patient.read');
    const e = getEncounter((req.params as Body).id);
    if (!e) throw new HttpError(404, 'Séjour introuvable');
    const p = mustPatient(e.patientId);
    const clinical = can(u, 'clinical.read') && hasCareRelationship(u, p.id);
    trace(req, u, clinical ? 'consultation_dossier_clinique' : 'consultation_sejour', p.id);
    return {
      encounter: clinical ? e : { ...e, data: { reason: e.data.reason, dischargePlan: e.data.dischargePlan } },
      patient: summary(p), identity: p.identity, clinicalAccess: clinical,
      clinical: clinical ? listClinical(p.id, e.id) : [],
      bed: e.bedId ? getBed(e.bedId) : null,
      tracking: trackingFor(e.id), bedRequest: bedRequestForEncounter(e.id), forecast: clinical ? forecastFor(e.id) : null,
      pendingBed: get("SELECT * FROM beds WHERE status = 'reserve' AND encounter_id = ? AND (id != ? OR ? IS NULL)", e.id, e.bedId, e.bedId) ?? null,
      bedUnits: all('SELECT code, name, floor FROM units'),
      movements: all('SELECT * FROM movements WHERE encounter_id = ? ORDER BY id', e.id),
      documents: listDocuments(p.id).filter((d: any) => d.encounter_id === e.id),
      templates: templatesFor(p.id, e.id),
    };
  });

  app.post('/api/encounters/:id/triage', async (req) => {
    const u = requirePerm(req, 'encounter.triage');
    const e = getEncounter((req.params as Body).id);
    if (!e) throw new HttpError(404, 'Séjour introuvable');
    requireClinicalAccess(req, e.patientId, true);
    const b = req.body as Body;
    triage(e.id, { level: String(b.level), vitals: b.vitals, pain: b.pain, note: b.note }, u.display_name);
    onTriage(e.id, u.id);
    trace(req, u, 'tri_ioa', e.patientId, `FRENCH ${b.level}`);
    const runs = await emit('encounter.triaged', { id: e.id }, u.username);
    return { ok: true, runs };
  });

  app.post('/api/encounters/:id/bed', async (req) => {
    const u = requirePerm(req, 'bed.update');
    const e = getEncounter((req.params as Body).id);
    if (!e) throw new HttpError(404, 'Séjour introuvable');
    const bedId = String((req.body as Body).bedId);
    const bed = getBed(bedId);
    if (!bed) throw new HttpError(404, 'Lit introuvable');
    if (!canPlace(u, bed)) {
      trace(req, u, 'refus:placement_hors_unite', e.patientId, bed.label);
      throw new HttpError(403, `Ce lit dépend d'une autre unité (${bed.unit}) : demandez-le au gestionnaire de lits.`);
    }
    // A bed reserved for another stay is not available.
    if (bed.status === 'reserve' && bed.encounter_id !== e.id) throw new HttpError(409, 'Lit réservé pour un autre patient');
    assignBed(e.id, bedId, u.username);
    onInstalled(e.id, bedId, u.username);
    closeTasks('demande_lit', bedId, u.username);
    trace(req, u, 'affectation_lit', e.patientId, bed.label);
    return { ok: true };
  });

  // Placement request for a precise bed in another unit: becomes a full bed request (reserved bed,
  // task to the bed manager or, when the cell is closed, to the receiving unit).
  app.post('/api/encounters/:id/bed-request', async (req) => {
    const u = requirePerm(req, 'bed.request');
    const e = getEncounter((req.params as Body).id);
    if (!e) throw new HttpError(404, 'Séjour introuvable');
    const bed = getBed(String((req.body as Body).bedId));
    if (!bed) throw new HttpError(404, 'Lit introuvable');
    if (!canRequest(u, bed)) throw new HttpError(400, 'Vous pouvez installer directement le patient dans ce lit.');
    createBedRequest(e.id, { bedId: bed.id }, u);
    trace(req, u, 'demande_lit', e.patientId, bed.label);
    return { ok: true };
  });

  app.post('/api/encounters/:id/discharge-plan', async (req) => {
    const u = requirePerm(req, 'encounter.discharge');
    const e = getEncounter((req.params as Body).id);
    if (!e) throw new HttpError(404, 'Séjour introuvable');
    requireClinicalAccess(req, e.patientId, true);
    const plan = req.body as DischargePlan;
    if (!plan.destination || !plan.plannedAt) throw new HttpError(400, 'Destination et date de sortie obligatoires');
    planDischarge(e.id, plan, u.username);
    trace(req, u, 'sortie_prevue', e.patientId, plan.destination);
    const runs = await emit('encounter.discharge_planned', { id: e.id, author: author(u) }, u.username);
    return { ok: true, runs };
  });

  app.post('/api/encounters/:id/discharge', async (req) => {
    const u = requireUser(req);
    if (!can(u, 'encounter.discharge') && !can(u, 'bed.manage')) throw new HttpError(403, 'Droit insuffisant');
    const e = getEncounter((req.params as Body).id);
    if (!e) throw new HttpError(404, 'Séjour introuvable');
    discharge(e.id, u.username);
    const open = bedRequestForEncounter(e.id);
    if (open && ['en_attente', 'lit_propose'].includes(open.status)) cancelBedRequest(open.id, u.username, 'patient sorti');
    trace(req, u, 'sortie', e.patientId);
    const runs = await emit('encounter.discharged', { id: e.id }, u.username);
    return { ok: true, runs };
  });

  /* ---------- Clinical record ---------- */
  app.post('/api/patients/:id/clinical', async (req) => {
    const id = (req.params as Body).id;
    const u = requireClinicalAccess(req, id, true);
    const b = req.body as Body;
    const itemId = addClinical(id, b.encounterId ?? null, b.kind, b.data ?? {}, { id: u.id, role: ROLES[u.role].label });
    trace(req, u, `ajout_${b.kind}`, id);
    return { id: itemId };
  });

  app.delete('/api/clinical/:id', async (req) => {
    const item = get<{ patient_id: string }>('SELECT patient_id FROM clinical_items WHERE id = ?', (req.params as Body).id);
    if (!item) throw new HttpError(404, 'Élément introuvable');
    const u = requireClinicalAccess(req, item.patient_id, true);
    retireClinical((req.params as Body).id);
    trace(req, u, 'retrait_donnee_clinique', item.patient_id);
    return { ok: true };
  });

  /* ---------- Documents ---------- */
  app.post('/api/documents', async (req) => {
    const u = requireUser(req);
    const b = req.body as Body;
    const p = mustPatient(b.patientId);
    const t = templatesFor(p.id, b.encounterId ?? null).find((x) => x.id === b.template);
    if (!t) throw new HttpError(400, 'Modèle inconnu');
    if (!can(u, t.category === 'clinique' ? 'document.clinical' : 'document.admin')) throw new HttpError(403, 'Droit insuffisant pour ce document');
    let extra: { synthesis?: Synthesis; sources?: any[] } | undefined;
    if (b.template === 'lettre_liaison') {
      requireClinicalAccess(req, p.id);
      const e = getEncounter(b.encounterId);
      if (!e) throw new HttpError(400, 'Séjour requis');
      extra = await draftDischargeSynthesis(p, e, listClinical(p.id, e.id));
    }
    const id = generateDocument(b.template, p.id, b.encounterId ?? null, author(u), extra);
    countReuse(b.template);
    trace(req, u, 'generation_document', p.id, b.template);
    return { id };
  });

  app.get('/api/documents/:id', async (req) => {
    const u = requireUser(req);
    const doc = getDocument((req.params as Body).id);
    if (!doc) throw new HttpError(404, 'Document introuvable');
    if (!canReadDocument(u, doc.template, doc.patientId)) throw new HttpError(403, 'Document médical : accès réservé');
    trace(req, u, 'consultation_document', doc.patientId, doc.template);
    return doc;
  });

  app.put('/api/documents/:id/synthesis', async (req) => {
    const u = requirePerm(req, 'document.clinical');
    const doc = getDocument((req.params as Body).id);
    if (!doc) throw new HttpError(404, 'Document introuvable');
    const s = (req.body as Body).synthesis as Synthesis;
    if (!s || !Array.isArray(s.paragraphs)) throw new HttpError(400, 'Synthèse invalide');
    const items = listClinical(doc.patientId, doc.encounterId ?? undefined);
    const warnings = checkSynthesis(s, doc.content.sources ?? [], items);
    updateSynthesis(doc.id, { ...s, followUp: s.followUp ?? [], vigilance: s.vigilance ?? [], warnings, generatedBy: doc.content.synthesis?.generatedBy ?? 'saisie manuelle' }, author(u));
    trace(req, u, 'modification_synthese', doc.patientId);
    return { ok: true, warnings };
  });

  app.post('/api/documents/:id/redraft', async (req) => {
    const u = requirePerm(req, 'ai.use');
    const doc = getDocument((req.params as Body).id);
    if (!doc || doc.template !== 'lettre_liaison' || !doc.encounterId) throw new HttpError(400, 'Document non éligible');
    requireClinicalAccess(req, doc.patientId);
    const p = mustPatient(doc.patientId);
    const e = getEncounter(doc.encounterId)!;
    const r = await draftDischargeSynthesis(p, e, listClinical(p.id, e.id));
    updateSynthesis(doc.id, r.synthesis, author(u));
    trace(req, u, 'redaction_ia', p.id, r.mode);
    return { mode: r.mode, warnings: r.synthesis.warnings };
  });

  app.post('/api/documents/:id/validate', async (req) => {
    const u = requirePerm(req, 'document.validate');
    const doc = getDocument((req.params as Body).id);
    if (!doc) throw new HttpError(404, 'Document introuvable');
    if ((req.body as Body)?.confirmReviewed !== true) throw new HttpError(400, 'Confirmez avoir relu le document');
    validateDocument(doc.id, author(u));
    trace(req, u, 'validation_document', doc.patientId, doc.template);
    const runs = await emit('document.validated', { id: doc.id, userId: u.id }, u.username);
    return { ok: true, runs };
  });

  app.get('/api/documents/:id/print', async (req, reply) => {
    const u = requireUser(req);
    const doc = getDocument((req.params as Body).id);
    if (!doc) throw new HttpError(404, 'Document introuvable');
    if (!canReadDocument(u, doc.template, doc.patientId)) throw new HttpError(403, 'Droit insuffisant');
    trace(req, u, 'impression_document', doc.patientId, doc.template);
    reply.type('text/html; charset=utf-8');
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${doc.title.replace(/</g, '')}</title><link rel="stylesheet" href="/print.css"></head><body>${doc.content.html}</body></html>`;
  });

  /* ---------- Beds and flow ---------- */
  app.get('/api/beds', async (req) => { const u = requirePerm(req, 'bed.read'); return listBeds((req.query as Body).unit || undefined, u); });
  app.get('/api/rooms', async (req) => { requirePerm(req, 'bed.read'); return listRooms((req.query as Body).unit || undefined); });
  app.get('/api/beds/capacity', async (req) => { requirePerm(req, 'bed.read'); return { units: capacityByUnit(), turnaroundMinutes: turnaroundMinutes() }; });
  app.get('/api/beds/:id/events', async (req) => { requirePerm(req, 'bed.read'); return all('SELECT * FROM bed_events WHERE bed_id = ? ORDER BY id DESC LIMIT 50', (req.params as Body).id); });

  app.post('/api/beds/:id/status', async (req) => {
    const u = requirePerm(req, 'bed.update');
    const to = String((req.body as Body).status) as BedStatus;
    if (to === 'occupe') throw new HttpError(400, 'L\'occupation se fait par affectation d\'un séjour');
    if (to === 'libere') throw new HttpError(400, 'La libération découle de la sortie du patient ou du bouton du lit');
    const bed = getBed((req.params as Body).id);
    if (!bed) throw new HttpError(404, 'Lit introuvable');
    if (!canPlace(u, bed)) throw new HttpError(403, `Lit d'une autre unité (${bed.unit}) : action réservée à l'unité ou au gestionnaire de lits.`);
    // Refusing a bed proposed for a request goes through the request (reason logged, request kept open).
    const linked = bed.status === 'reserve' && to === 'libre' ? get<{ id: string }>("SELECT id FROM bed_requests WHERE bed_id = ? AND status = 'lit_propose'", bed.id) : undefined;
    if (linked) { refuseBedRequest(linked.id, String((req.body as Body).reason ?? 'autre'), u.username, u.unit); return getBed(bed.id); }
    const updated = setBedStatus(bed.id, to, 'utilisateur', u.username, (req.body as Body).detail);
    if (bed.status === 'reserve' && to === 'libre') closeTasks('demande_lit', bed.id, u.username);
    return updated;
  });

  app.post('/api/beds/:id/capacity', async (req) => {
    const u = requirePerm(req, 'bed.manage');
    const b = req.body as Body;
    const bed = setCapacity((req.params as Body).id, String(b.state), u.username, b.reason);
    trace(req, u, 'capacite_lit', null, `${bed.label} ${b.state}`);
    return bed;
  });

  app.post('/api/beds/publish-ror', async (req) => {
    const u = requirePerm(req, 'bed.manage');
    trace(req, u, 'publication_ror');
    return publishCapacityToRor(u.username);
  });

  /* ---------- Connected-bed fleet ---------- */
  app.get('/api/devices', async (req) => { requirePerm(req, 'device.manage'); return listDevices(); });

  app.post('/api/devices/pair-confirm', async (req) => {
    const u = requirePerm(req, 'device.manage');
    const b = req.body as Body;
    confirmPairing(String(b.serial), String(b.code), String(b.bedId), u.username);
    return { ok: true };
  });

  app.post('/api/devices/:serial/unpair', async (req) => {
    const u = requirePerm(req, 'device.manage');
    unpair((req.params as Body).serial, u.username);
    return { ok: true };
  });

  // Device-facing endpoints: no user session; authenticated by pairing code, then HMAC signature.
  app.post('/api/device/pair-request', async (req) => {
    const b = req.body as Body;
    return pairRequest(String(b.serial), String(b.kind), b.firmware);
  });
  app.post('/api/device/pair-status', async (req) => {
    const b = req.body as Body;
    try { return pairStatus(String(b.serial), String(b.code)); } catch { throw new HttpError(404, 'Inconnu'); }
  });
  app.post('/api/device/events', async (req) => {
    const h = req.headers;
    const body = (req as FastifyRequest & { rawBody?: string }).rawBody ?? JSON.stringify(req.body);
    try {
      return ingestDeviceEvent({ serial: h['x-device-serial'] as string, ts: h['x-device-ts'] as string, nonce: h['x-device-nonce'] as string, signature: h['x-device-signature'] as string }, body);
    } catch (e) {
      throw new HttpError(401, e instanceof Error ? e.message : 'Refusé');
    }
  });

  // Simulator: stands in for the hardware during the PoC.
  app.get('/api/sim/devices', async (req) => { requirePerm(req, 'device.manage'); return simList(); });
  app.post('/api/sim/power-on', async (req) => { requirePerm(req, 'device.manage'); return simPowerOn((req.body as Body).kind === 'balise_ble' ? 'balise_ble' : 'bouton_lit'); });
  app.post('/api/sim/:serial/collect', async (req) => { requirePerm(req, 'device.manage'); return simCollectSecret((req.params as Body).serial); });
  app.post('/api/sim/:serial/press', async (req) => { requirePerm(req, 'bed.read'); return simPress((req.params as Body).serial); });
  app.post('/api/sim/:serial/zone', async (req) => { requirePerm(req, 'device.manage'); return simZone((req.params as Body).serial, String((req.body as Body).zone)); });
  app.delete('/api/sim/:serial', async (req) => { requirePerm(req, 'device.manage'); simForget((req.params as Body).serial); return { ok: true }; });

  /* ---------- Tasks, automation, outbox ---------- */
  app.get('/api/tasks', async (req) => {
    const u = requireUser(req);
    sweepAll();
    return listTasks(u.role, u.unit).map((t) => {
      let patientName: string | null = null;
      if (t.patient_id && can(u, 'patient.read')) { const p = getPatient(t.patient_id); if (p) patientName = displayName(p.identity); }
      return { ...t, patientName };
    });
  });

  app.post('/api/tasks/:id/done', async (req) => {
    const u = requireUser(req);
    const t = get<{ role: string }>('SELECT role FROM tasks WHERE id = ?', (req.params as Body).id);
    if (!t || t.role !== u.role) throw new HttpError(403, 'Tâche d\'un autre rôle');
    completeTask((req.params as Body).id, u.username);
    return { ok: true };
  });

  app.get('/api/workflows', async (req) => {
    requireUser(req);
    return all<any>('SELECT * FROM workflow_runs ORDER BY id DESC LIMIT 100').map((r) => ({ ...r, steps: JSON.parse(r.steps) }));
  });

  app.get('/api/outbox', async (req) => { requireUser(req); return all('SELECT * FROM outbox ORDER BY id DESC LIMIT 100'); });

  /* ---------- AI ---------- */
  app.get('/api/ai/status', async (req) => { requireUser(req); return aiStatus(Boolean((req.query as Body).force)); });

  /* ---------- Security, audit, indicators ---------- */
  app.get('/api/audit', async (req) => {
    requirePerm(req, 'audit.read');
    const q = req.query as Body;
    return all('SELECT seq, at, actor, role, action, resource, resource_id, patient_id, outcome, detail, ip, hash FROM audit_log ORDER BY seq DESC LIMIT ?', Math.min(Number(q.limit ?? 200) || 200, 1000));
  });
  app.get('/api/audit/verify', async (req) => { requirePerm(req, 'audit.read'); return verifyChain(); });

  app.get('/api/security/overview', async (req) => {
    requirePerm(req, 'security.read');
    const count = (t: string) => get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${t}`)?.n ?? 0;
    return {
      keyring: keyringInfo(),
      encryptedRecords: { patients: count('patients'), encounters: count('encounters'), clinical_items: count('clinical_items'), documents: count('documents'), coverages: count('coverages') },
      activeSessions: count('sessions'),
      breakGlass: all('SELECT g.granted_at, g.reason, u.username, g.patient_id FROM access_grants g JOIN users u ON u.id = g.user_id ORDER BY g.granted_at DESC LIMIT 20'),
      refusals24h: get<{ n: number }>("SELECT COUNT(*) AS n FROM audit_log WHERE outcome = 'refuse' AND at > ?", new Date(Date.now() - 86_400_000).toISOString())?.n ?? 0,
      chain: verifyChain(),
      ai: await aiStatus(),
      controls: [
        'Chiffrement enveloppe AES-256-GCM par enregistrement : clé de données unique, données associées liées à la ligne',
        'Index aveugles HMAC-SHA256 : recherche sans déchiffrer',
        'Journal d\'audit chaîné (HMAC), vérifiable à tout moment',
        'Accès clinique limité à l\'équipe de soins ; bris de glace motivé, limité à 1 h et tracé',
        'Sessions HttpOnly SameSite=Strict, expiration après 15 min d\'inactivité',
        'Mots de passe scrypt, limitation des tentatives de connexion',
        'Dispositifs : appairage par code, messages signés HMAC, anti-rejeu',
        'IA Mistral hébergée localement, pseudonymisation avant prompt, contrôles automatiques des sorties',
      ],
    };
  });

  app.get('/api/metrics', async (req) => {
    requireUser(req);
    const n = (sql: string, ...p: unknown[]) => get<{ n: number }>(sql, ...p)?.n ?? 0;
    const letters = all<{ discharged_at: string; validated_at: string | null }>(
      "SELECT e.discharged_at, (SELECT MIN(validated_at) FROM documents d WHERE d.encounter_id = e.id AND d.template = 'lettre_liaison' AND d.status != 'brouillon') AS validated_at FROM encounters e WHERE e.status = 'sorti'",
    );
    const sameDay = letters.filter((l) => l.validated_at && l.validated_at.slice(0, 10) <= l.discharged_at.slice(0, 10)).length;
    const statuses = all<{ identity_status: string; n: number }>('SELECT identity_status, COUNT(*) AS n FROM patients WHERE merged_into IS NULL GROUP BY identity_status');
    const total = statuses.reduce((a, s) => a + s.n, 0);
    return {
      fieldsReused: n("SELECT value AS n FROM counters WHERE name = 'fields_reused'"),
      documentsGenerated: n('SELECT COUNT(*) AS n FROM documents'),
      lettersSameDayRate: letters.length ? Math.round((sameDay / letters.length) * 100) : null,
      dischargedStays: letters.length,
      insQualifiedRate: total ? Math.round(((statuses.find((s) => s.identity_status === 'qualifiee')?.n ?? 0) / total) * 100) : null,
      identityStatuses: statuses,
      openDuplicates: n("SELECT COUNT(*) AS n FROM tasks WHERE kind = 'doublon' AND status = 'a_faire'"),
      coverageBlocking: n("SELECT COUNT(*) AS n FROM coverages WHERE status = 'bloquant'"),
      bedTurnaroundMinutes: turnaroundMinutes(),
      tasksOpen: taskCounts(),
      automationRuns: n('SELECT COUNT(*) AS n FROM workflow_runs'),
      messagesSent: n('SELECT COUNT(*) AS n FROM outbox'),
      activeStays: n("SELECT COUNT(*) AS n FROM encounters WHERE status != 'sorti'"),
    };
  });
}
