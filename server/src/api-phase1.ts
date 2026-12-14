import type { FastifyInstance, FastifyRequest } from 'fastify';
import { all, get } from './db.ts';
import { audit } from './audit.ts';
import { can, hasCareRelationship, HttpError, requirePerm, requireUser, type User } from './auth.ts';
import { getEncounter } from './modules/encounters.ts';
import { canPlace, getBed, rorStatus } from './modules/beds.ts';
import { markSeen, recordReevaluation, sweepEd, takeOwnership, trackingFor, ED_PROTOCOL } from './modules/edtracking.ts';
import { answerOpinion, cancelOpinion, opinionsForEncounter, opinionsForUnit, requestOpinion, sweepOpinions, OPINION_SLA_MIN } from './modules/opinions.ts';
import { cancelBedRequest, cellOpen, createBedRequest, forecast, listDestinations, openBedRequests, proposeBed, refusalStats, refuseBedRequest, REFUSAL_REASONS, CELL_HOURS } from './modules/bedrequests.ts';
import { avoidableDaysByReason, forecastFor, markMedicallyFit, setDelayReason, setForecastDate, sweepDischarges, DELAY_REASONS } from './modules/dischargeforecast.ts';
import { sweepPhase2 } from './api-phase2.ts';
import { createMeasure, endMeasure, endRestraint, getMeasure, jldFile, listMeasures, markJldInformed, register, renewRestraint, signDocument, startRestraint, sweepPsy, MODES, RULES, RESTRAINT_RULES } from './modules/psy.ts';

type Body = Record<string, any>;
const trace = (req: FastifyRequest, u: User, action: string, patientId?: string | null, detail?: string) =>
  audit({ actor: u.username, role: u.role, action, patientId: patientId ?? null, detail, ip: req.ip });

/** Deadline sweeps (no background scheduler on serverless hosting: they run when work is read). */
export function sweepAll() {
  sweepEd();
  sweepOpinions();
  sweepDischarges();
  sweepPsy();
  sweepPhase2();
}

function encounterFor(req: FastifyRequest, write = false) {
  const u = requirePerm(req, write ? 'clinical.write' : 'clinical.read');
  const e = getEncounter((req.params as Body).id);
  if (!e) throw new HttpError(404, 'Séjour introuvable');
  if (!hasCareRelationship(u, e.patientId)) throw new HttpError(403, 'Patient hors de votre équipe de soins');
  return { u, e };
}

function requirePsy(req: FastifyRequest) {
  const u = requireUser(req);
  if (u.unit !== 'PSY' && !['dim', 'rssi'].includes(u.role)) throw new HttpError(403, 'Réservé à l\'équipe de psychiatrie et au bureau des admissions');
  return u;
}

export function registerPhase1(app: FastifyInstance) {
  /* ---------- Emergency department: owner and clocks ---------- */
  app.get('/api/ed/protocol', async (req) => { requireUser(req); return ED_PROTOCOL; });
  app.get('/api/ed/:id', async (req) => { const { e } = encounterFor(req); return trackingFor(e.id); });
  app.post('/api/ed/:id/take', async (req) => {
    const { u, e } = encounterFor(req, true);
    takeOwnership(e.id, u);
    trace(req, u, 'prise_en_charge_referent', e.patientId);
    return trackingFor(e.id);
  });
  app.post('/api/ed/:id/seen', async (req) => {
    const { u, e } = encounterFor(req, true);
    if (u.role !== 'medecin') throw new HttpError(403, 'Réservé aux médecins');
    markSeen(e.id, u);
    trace(req, u, 'premier_contact_medical', e.patientId);
    return trackingFor(e.id);
  });
  app.post('/api/ed/:id/reevaluation', async (req) => {
    const { u, e } = encounterFor(req, true);
    const b = req.body as Body;
    recordReevaluation(e.id, u, { vitals: b.vitals ?? {}, note: b.note ?? '' });
    trace(req, u, 'reevaluation', e.patientId);
    return trackingFor(e.id);
  });

  /* ---------- Specialist opinions ---------- */
  app.get('/api/opinions/meta', async (req) => { requireUser(req); return { sla: OPINION_SLA_MIN, units: all('SELECT code, name FROM units ORDER BY code') }; });
  app.get('/api/encounters/:id/opinions', async (req) => { const { e } = encounterFor(req); return opinionsForEncounter(e.id); });
  app.post('/api/encounters/:id/opinions', async (req) => {
    const { u, e } = encounterFor(req, true);
    if (u.role !== 'medecin') throw new HttpError(403, 'Demande d\'avis réservée aux médecins');
    const b = req.body as Body;
    if (b.unit === e.unit) throw new HttpError(400, 'Choisissez une autre unité que celle du patient');
    const id = requestOpinion(e.id, String(b.unit), String(b.urgency), String(b.question ?? ''), u);
    trace(req, u, 'demande_avis', e.patientId, String(b.unit));
    return { id };
  });
  app.get('/api/opinions', async (req) => {
    const u = requireUser(req);
    sweepOpinions();
    return u.unit ? opinionsForUnit(u.unit) : [];
  });
  app.post('/api/opinions/:id/answer', async (req) => {
    const u = requirePerm(req, 'clinical.write');
    if (u.role !== 'medecin') throw new HttpError(403, 'Réponse réservée aux médecins');
    answerOpinion((req.params as Body).id, String((req.body as Body).answer ?? ''), u);
    trace(req, u, 'reponse_avis', null, (req.params as Body).id);
    return { ok: true };
  });
  app.post('/api/opinions/:id/cancel', async (req) => {
    const u = requirePerm(req, 'clinical.write');
    cancelOpinion((req.params as Body).id, u);
    return { ok: true };
  });

  /* ---------- Bed requests and forecast ---------- */
  app.get('/api/bed-destinations', async (req) => { requireUser(req); return listDestinations(); });
  app.post('/api/encounters/:id/bed-requests', async (req) => {
    const u = requireUser(req);
    if (!can(u, 'bed.request') && !can(u, 'bed.manage')) throw new HttpError(403, 'Droit insuffisant');
    const e = getEncounter((req.params as Body).id);
    if (!e) throw new HttpError(404, 'Séjour introuvable');
    const b = req.body as Body;
    if (b.bedId) { const bed = getBed(String(b.bedId)); if (bed && canPlace(u, bed)) throw new HttpError(400, 'Vous pouvez installer directement le patient dans ce lit.'); }
    const id = createBedRequest(e.id, { destination: b.destination, bedId: b.bedId, note: b.note }, u);
    trace(req, u, 'demande_lit', e.patientId, b.destination ?? b.bedId);
    return { id };
  });
  app.get('/api/bed-requests', async (req) => {
    requirePerm(req, 'bed.read');
    return { open: openBedRequests(), refusals: refusalStats(), reasons: REFUSAL_REASONS, cellOpen: cellOpen(), cellHours: CELL_HOURS };
  });
  app.post('/api/bed-requests/:id/propose', async (req) => {
    const u = requirePerm(req, 'bed.update');
    const bed = getBed(String((req.body as Body).bedId));
    if (!bed) throw new HttpError(404, 'Lit introuvable');
    if (!canPlace(u, bed)) throw new HttpError(403, 'Lit d\'une autre unité : réservé à cette unité ou au gestionnaire de lits');
    proposeBed((req.params as Body).id, bed.id, u.username);
    trace(req, u, 'proposition_lit', null, bed.label);
    return { ok: true };
  });
  app.post('/api/bed-requests/:id/refuse', async (req) => {
    const u = requirePerm(req, 'bed.update');
    const r = get<{ unit: string }>('SELECT unit FROM bed_requests WHERE id = ?', (req.params as Body).id);
    if (!r) throw new HttpError(404, 'Demande introuvable');
    if (!can(u, 'bed.manage') && u.unit !== r.unit) throw new HttpError(403, 'Seule l\'unité sollicitée ou le gestionnaire de lits peut refuser');
    refuseBedRequest((req.params as Body).id, String((req.body as Body).reason), u.username, u.unit);
    trace(req, u, 'refus_demande_lit', null, String((req.body as Body).reason));
    return { ok: true };
  });
  app.post('/api/bed-requests/:id/cancel', async (req) => {
    const u = requireUser(req);
    if (!can(u, 'bed.request') && !can(u, 'bed.manage')) throw new HttpError(403, 'Droit insuffisant');
    cancelBedRequest((req.params as Body).id, u.username);
    return { ok: true };
  });
  app.get('/api/beds/forecast', async (req) => {
    requirePerm(req, 'bed.read');
    sweepDischarges();
    return { units: forecast(), cellOpen: cellOpen(), cellHours: CELL_HOURS, ror: rorStatus(), avoidable: avoidableDaysByReason() };
  });

  /* ---------- Forecast discharge date ---------- */
  app.get('/api/discharge/reasons', async (req) => { requireUser(req); return DELAY_REASONS; });
  app.get('/api/encounters/:id/discharge-forecast', async (req) => { const { e } = encounterFor(req); return forecastFor(e.id); });
  app.post('/api/encounters/:id/discharge-forecast', async (req) => {
    const { u, e } = encounterFor(req, true);
    if (u.role !== 'medecin') throw new HttpError(403, 'Date fixée par un médecin');
    setForecastDate(e.id, String((req.body as Body).date), u.username);
    trace(req, u, 'date_sortie_previsionnelle', e.patientId, String((req.body as Body).date));
    return forecastFor(e.id);
  });
  app.post('/api/encounters/:id/medically-fit', async (req) => {
    const { u, e } = encounterFor(req, true);
    if (u.role !== 'medecin') throw new HttpError(403, 'Décision médicale');
    markMedicallyFit(e.id, u.username, (req.body as Body).fit !== false);
    trace(req, u, 'medicalement_sortant', e.patientId);
    return forecastFor(e.id);
  });
  app.post('/api/encounters/:id/delay-reason', async (req) => {
    const { u, e } = encounterFor(req, true);
    const b = req.body as Body;
    setDelayReason(e.id, String(b.reason), b.detail ? String(b.detail) : null, u.username);
    trace(req, u, 'motif_attente_sortie', e.patientId, String(b.reason));
    return forecastFor(e.id);
  });

  /* ---------- Psychiatry: legal deadlines ---------- */
  app.get('/api/psy/rules', async (req) => { requireUser(req); return { modes: MODES, rules: RULES, restraint: RESTRAINT_RULES }; });
  app.get('/api/psy/measures', async (req) => { requirePsy(req); sweepPsy(); return listMeasures(String((req.query as Body).status ?? 'active')); });
  app.get('/api/psy/measures/:id', async (req) => {
    const u = requirePsy(req);
    const m = getMeasure((req.params as Body).id);
    if (!m) throw new HttpError(404, 'Mesure introuvable');
    trace(req, u, 'consultation_mesure_ssc', m.patientId);
    return m;
  });
  app.post('/api/psy/measures', async (req) => {
    const u = requirePsy(req);
    const b = req.body as Body;
    const id = createMeasure(String(b.patientId), String(b.mode), b.encounterId ?? null, b.tiers ?? null, u);
    trace(req, u, 'admission_ssc', String(b.patientId), String(b.mode));
    return { id };
  });
  app.post('/api/psy/measures/:id/documents', async (req) => {
    const u = requirePsy(req);
    const b = req.body as Body;
    const id = signDocument((req.params as Body).id, String(b.kind), { text: String(b.text ?? ''), authorName: b.authorName, documentDate: b.documentDate }, u);
    trace(req, u, `piece_ssc:${b.kind}`, null, (req.params as Body).id);
    return { id };
  });
  app.post('/api/psy/measures/:id/end', async (req) => {
    const u = requirePsy(req);
    endMeasure((req.params as Body).id, u, String((req.body as Body).reason ?? ''));
    trace(req, u, 'levee_ssc', null, (req.params as Body).id);
    return { ok: true };
  });
  app.get('/api/psy/measures/:id/jld-file', async (req, reply) => {
    const u = requirePsy(req);
    trace(req, u, 'edition_saisine_jld', null, (req.params as Body).id);
    reply.type('text/html; charset=utf-8');
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Saisine du JLD</title><link rel="stylesheet" href="/print.css"></head><body>${jldFile((req.params as Body).id)}</body></html>`;
  });
  app.post('/api/psy/restraints', async (req) => {
    const u = requirePsy(req);
    const b = req.body as Body;
    const id = startRestraint(String(b.patientId), b.kind, String(b.reason ?? ''), b.measureId ?? null, u);
    trace(req, u, `debut_${b.kind}`, String(b.patientId));
    return { id };
  });
  app.post('/api/psy/restraints/:id/renew', async (req) => { const u = requirePsy(req); const r = renewRestraint((req.params as Body).id, u); trace(req, u, 'renouvellement_isolement_contention', null, (req.params as Body).id); return r; });
  app.post('/api/psy/restraints/:id/end', async (req) => { const u = requirePsy(req); endRestraint((req.params as Body).id, u); trace(req, u, 'levee_isolement_contention', null, (req.params as Body).id); return { ok: true }; });
  app.post('/api/psy/restraints/:id/jld-informed', async (req) => { const u = requirePsy(req); markJldInformed((req.params as Body).id, u); trace(req, u, 'information_jld', null, (req.params as Body).id); return { ok: true }; });
  app.get('/api/psy/register', async (req) => { requirePsy(req); return register(); });
}
