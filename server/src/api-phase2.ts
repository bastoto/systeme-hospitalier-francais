import type { FastifyInstance, FastifyRequest } from 'fastify';
import { get } from './db.ts';
import { audit } from './audit.ts';
import { emit } from './events.ts';
import { can, hasCareRelationship, HttpError, requirePerm, requireUser, type User } from './auth.ts';
import { getEncounter } from './modules/encounters.ts';
import { generateDocument } from './modules/documents.ts';
import { countReuse } from './workflows.ts';
import * as ori from './modules/orientation.ts';
import * as tr from './modules/transport.ts';
import * as th from './modules/theatre.ts';
import * as rpu from './modules/rpu.ts';
import * as cod from './modules/coding.ts';
import * as ind from './modules/indicators.ts';

type Body = Record<string, any>;
const P = (req: FastifyRequest) => req.params as Body;
const B = (req: FastifyRequest) => (req.body ?? {}) as Body;
const trace = (req: FastifyRequest, u: User, action: string, patientId?: string | null, detail?: string) =>
  audit({ actor: u.username, role: u.role, action, patientId: patientId ?? null, detail, ip: req.ip });
const anyPerm = (req: FastifyRequest, ...perms: string[]) => {
  const u = requireUser(req);
  if (!perms.some((p) => can(u, p))) throw new HttpError(403, `Droit insuffisant (${perms.join(' ou ')})`);
  return u;
};
function stay(req: FastifyRequest, u: User, clinical = true) {
  const e = getEncounter(P(req).id);
  if (!e) throw new HttpError(404, 'Séjour introuvable');
  if (clinical && can(u, 'clinical.read') && !hasCareRelationship(u, e.patientId)) throw new HttpError(403, 'Patient hors de votre équipe de soins');
  return e;
}

export function sweepPhase2() {
  ori.sweepOrientations();
  th.sweepTheatre();
  cod.sweepCoding();
}

export function registerPhase2(app: FastifyInstance) {
  /* ---------- Orientation (ViaTrajectoire) and home discharge ---------- */
  app.get('/api/orientation/meta', async (req) => { requireUser(req); return { kinds: ori.KINDS, directory: ori.DIRECTORY, maxParallel: ori.MAX_PARALLEL, reminderHours: ori.REMINDER_HOURS, homeItems: ori.HOME_ITEMS, homeStatus: ori.HOME_STATUS }; });
  // The medical part is health data: shown only to clinicians (the social worker sees the social part).
  const mask = (u: User, o: ReturnType<typeof ori.orientationView>) => (can(u, 'clinical.read') ? o : { ...o, medical: null });
  app.get('/api/encounters/:id/orientation', async (req) => {
    const u = anyPerm(req, 'orientation.medical', 'orientation.social', 'orientation.checklist', 'clinical.read');
    const e = stay(req, u);
    return { orientations: ori.orientationsFor(e.id).map((o) => mask(u, o)), checklist: ori.checklistFor(e.id), fit: Boolean(get('SELECT 1 FROM discharge_forecasts WHERE encounter_id = ? AND fit_at IS NOT NULL', e.id)) };
  });
  app.get('/api/orientations', async (req) => { const u = anyPerm(req, 'orientation.medical', 'orientation.social'); ori.sweepOrientations(); return ori.openOrientations().map((o) => mask(u, o)); });
  app.post('/api/encounters/:id/orientation', async (req) => {
    const u = anyPerm(req, 'orientation.medical', 'orientation.social');
    const e = stay(req, u);
    const id = ori.createOrientation(e.id, String(B(req).kind), u);
    trace(req, u, 'orientation_creation', e.patientId, String(B(req).kind));
    return { id };
  });
  const orientationOf = (id: string) => { const r = get<{ patient_id: string; encounter_id: string }>('SELECT patient_id, encounter_id FROM orientation_requests WHERE id = ?', id); if (!r) throw new HttpError(404, 'Demande introuvable'); return r; };
  app.patch('/api/orientation/:id', async (req) => {
    const part = B(req).part === 'medical' ? 'medical' : 'social';
    const u = requirePerm(req, part === 'medical' ? 'orientation.medical' : 'orientation.social');
    const r = orientationOf(P(req).id);
    if (part === 'medical' && !hasCareRelationship(u, r.patient_id)) throw new HttpError(403, 'Patient hors de votre équipe de soins');
    ori.updatePart(P(req).id, part, B(req).patch ?? {}, u);
    return { ok: true };
  });
  app.post('/api/orientation/:id/sign', async (req) => {
    const part = B(req).part === 'medical' ? 'medical' : 'social';
    const u = requirePerm(req, part === 'medical' ? 'orientation.medical' : 'orientation.social');
    const r = orientationOf(P(req).id);
    ori.signPart(P(req).id, part, u);
    trace(req, u, `orientation_signature_${part}`, r.patient_id);
    return { ok: true };
  });
  app.post('/api/orientation/:id/send', async (req) => {
    const u = anyPerm(req, 'orientation.medical', 'orientation.social');
    const r = orientationOf(P(req).id);
    const n = ori.sendOrientation(P(req).id, Array.isArray(B(req).establishments) ? B(req).establishments.map(String) : [], u);
    trace(req, u, 'orientation_envoi', r.patient_id, `${n} établissement(s)`);
    return { sent: n };
  });
  app.post('/api/orientation/targets/:id/answer', async (req) => {
    const u = anyPerm(req, 'orientation.medical', 'orientation.social');
    ori.answerTarget(P(req).id, String(B(req).status), { proposedDate: B(req).proposedDate, reason: B(req).reason }, `simulation:${u.username}`);
    return { ok: true };
  });
  app.post('/api/orientation/targets/:id/confirm', async (req) => {
    const u = anyPerm(req, 'orientation.medical', 'orientation.social');
    ori.confirmAdmission(P(req).id, u);
    trace(req, u, 'orientation_admission_confirmee', null, P(req).id);
    return { ok: true };
  });
  app.post('/api/orientation/:id/cancel', async (req) => { const u = anyPerm(req, 'orientation.medical', 'orientation.social'); ori.cancelOrientation(P(req).id, u); return { ok: true }; });
  app.post('/api/encounters/:id/checklist', async (req) => {
    const u = requirePerm(req, 'orientation.checklist');
    const e = stay(req, u);
    const b = B(req);
    const r = ori.updateChecklistItem(e.id, String(b.key), { status: String(b.status), contact: b.contact, date: b.date, note: b.note }, u);
    trace(req, u, 'checklist_sortie', e.patientId, `${b.key}:${b.status}`);
    return r;
  });
  app.post('/api/encounters/:id/had-pack', async (req) => {
    const u = requirePerm(req, 'document.clinical');
    if (u.role !== 'medecin') throw new HttpError(403, 'Demande d\'HAD prescrite par un médecin');
    const e = stay(req, u);
    const id = generateDocument('demande_had', e.patientId, e.id, { id: u.id, name: u.display_name, rpps: u.rpps });
    countReuse('demande_had');
    trace(req, u, 'generation_document', e.patientId, 'demande_had');
    return { id };
  });

  /* ---------- Patient transport ---------- */
  app.get('/api/transports', async (req) => {
    anyPerm(req, 'transport.order', 'transport.prescribe', 'bed.manage');
    return { orders: tr.listTransports((req.query as Body).all !== '1'), metrics: tr.transportMetrics(), modes: tr.MODES, status: tr.STATUS, carriers: tr.CARRIERS };
  });
  app.get('/api/encounters/:id/transports', async (req) => { const u = anyPerm(req, 'transport.order', 'transport.prescribe', 'clinical.read'); const e = stay(req, u); return tr.transportsFor(e.id); });
  app.post('/api/encounters/:id/transports', async (req) => {
    const u = requirePerm(req, 'transport.prescribe');
    const e = stay(req, u);
    const b = B(req);
    const id = tr.prescribeTransport(e.id, { mode: String(b.mode), seated: b.seated, reason: b.reason, destination: b.destination, wantedAt: b.wantedAt }, u);
    trace(req, u, 'prescription_transport', e.patientId, String(b.mode));
    return { id };
  });
  const transportAction = (path: string, perm: string[], fn: (id: string, u: User, b: Body) => unknown, action: string) =>
    app.post(`/api/transports/:id/${path}`, async (req) => { const u = anyPerm(req, ...perm); const r = fn(P(req).id, u, B(req)); trace(req, u, action, null, P(req).id); return { ok: true, result: r ?? null }; });
  transportAction('order', ['transport.order'], (id, u) => tr.orderTransport(id, u), 'commande_transport');
  transportAction('accept', ['transport.order'], (id, _u, b) => tr.acceptTransport(id, String(b.promisedAt ?? new Date(Date.now() + 45 * 60000).toISOString())), 'acceptation_transport_simulee');
  transportAction('ready', ['transport.order', 'clinical.write'], (id) => tr.markReady(id), 'patient_pret_transport');
  transportAction('pickup', ['transport.order', 'clinical.write'], (id) => tr.markPickedUp(id), 'prise_en_charge_transport');
  transportAction('cancel', ['transport.order', 'transport.prescribe'], (id, u, b) => tr.cancelTransport(id, String(b.reason ?? ''), u), 'annulation_transport');

  /* ---------- Theatre ---------- */
  const theatreUser = (req: FastifyRequest) => {
    const u = requireUser(req);
    if (!can(u, 'theatre.request') && !can(u, 'theatre.program') && u.unit !== 'BLOC') throw new HttpError(403, 'Réservé aux équipes chirurgicales et du bloc');
    return u;
  };
  app.get('/api/theatre/meta', async (req) => { theatreUser(req); return { rooms: th.ROOMS, session: th.SESSION, sides: th.SIDES, cancelReasons: th.CANCEL_REASONS }; });
  app.get('/api/theatre/programme', async (req) => {
    theatreUser(req);
    th.sweepTheatre();
    const q = req.query as Body;
    return th.programme(/^\d{4}-\d{2}-\d{2}$/.test(q.from ?? '') ? q.from : new Date().toISOString().slice(0, 10), Math.min(14, Number(q.days ?? 7) || 7));
  });
  app.get('/api/theatre/requests', async (req) => { theatreUser(req); return th.requests(); });
  app.get('/api/theatre/indicators', async (req) => { anyPerm(req, 'theatre.program', 'theatre.request', 'quality.read'); return th.theatreIndicators(); });
  app.get('/api/theatre/cases/:id', async (req) => { const u = theatreUser(req); const c = th.getCase(P(req).id); if (!c) throw new HttpError(404, 'Intervention introuvable'); trace(req, u, 'consultation_intervention', c.patientId); return c; });
  app.get('/api/patients/:id/theatre', async (req) => { theatreUser(req); return th.casesForPatient(P(req).id); });
  app.post('/api/theatre/cases', async (req) => {
    const u = requirePerm(req, 'theatre.request');
    const b = B(req);
    const id = th.requestCase({ patientId: String(b.patientId), encounterId: b.encounterId ?? null, procedure: String(b.procedure ?? ''), side: String(b.side ?? ''), durationMin: Number(b.durationMin), ambulatory: Boolean(b.ambulatory), material: Array.isArray(b.material) ? b.material : [], anticoag: b.anticoag ?? null, notes: b.notes }, u);
    trace(req, u, 'demande_programmation', String(b.patientId));
    return { id };
  });
  const caseAction = (path: string, check: (u: User) => boolean, fn: (id: string, u: User, b: Body) => unknown, action: string) =>
    app.post(`/api/theatre/cases/:id/${path}`, async (req) => {
      const u = theatreUser(req);
      if (!check(u)) throw new HttpError(403, 'Action réservée');
      const result = fn(P(req).id, u, B(req));
      trace(req, u, action, get<{ patient_id: string }>('SELECT patient_id FROM theatre_cases WHERE id = ?', P(req).id)?.patient_id ?? null);
      return { ok: true, result: result ?? null };
    });
  const programmer = (u: User) => can(u, 'theatre.program') || can(u, 'theatre.request');
  caseAction('hold', programmer, (id, _u, b) => th.setHold(id, b.waitingFor ? String(b.waitingFor) : null), 'attente_resultat_bloc');
  caseAction('program', programmer, (id, u, b) => th.programCase(id, { room: String(b.room), day: String(b.day), start: String(b.start) }, u), 'programmation_bloc');
  caseAction('cancel', programmer, (id, u, b) => th.cancelCase(id, String(b.reason), u), 'annulation_bloc');
  caseAction('reprogram', programmer, (id, u, b) => th.reprogramCase(id, { room: String(b.room), day: String(b.day), start: String(b.start), reason: String(b.reason ?? '') }, u), 'reprogrammation_bloc');
  caseAction('anaesthesia', (u) => u.role === 'medecin' && u.unit === 'BLOC', (id, u) => th.validateAnaesthesia(id, u), 'validation_anesthesie');
  caseAction('material', (u) => can(u, 'theatre.program'), (id, u, b) => th.markMaterial(id, b.step, u), 'materiel_bloc');
  caseAction('time', (u) => u.unit === 'BLOC' || can(u, 'theatre.program'), (id, _u, b) => th.recordTime(id, String(b.step)), 'horodatage_bloc');
  caseAction('report', (u) => u.role === 'medecin', (id, u) => th.signReport(id, u), 'signature_cro');
  app.post('/api/theatre/messages/:id/ack', async (req) => { theatreUser(req); th.acknowledgeMessage(P(req).id); return { ok: true }; });

  /* ---------- RPU, billing, tension, ED discharge pack ---------- */
  app.get('/api/rpu/meta', async (req) => { requireUser(req); return { motifs: rpu.MOTIFS.map(({ code, label }) => ({ code, label })), diagnoses: rpu.DIAGNOSES, ccmu: rpu.CCMU, fpu: rpu.FPU }; });
  app.get('/api/encounters/:id/rpu', async (req) => {
    const u = anyPerm(req, 'rpu.write', 'rpu.validate', 'clinical.read');
    const e = stay(req, u);
    const r = rpu.rpuFor(e.id);
    if (!r) throw new HttpError(400, 'Pas de RPU pour ce séjour');
    return { ...r, xml: rpu.rpuXml(e.id) };
  });
  app.post('/api/encounters/:id/rpu', async (req) => {
    const u = requirePerm(req, 'rpu.write');
    const e = stay(req, u);
    const b = B(req);
    if (b.ccmu !== undefined && u.role !== 'medecin') throw new HttpError(403, 'La gravité CCMU est une cotation médicale');
    const r = rpu.saveRpu(e.id, { motif: b.motif, ccmu: b.ccmu, dp: b.dp, das: b.das, notes: b.notes }, u);
    trace(req, u, 'codage_rpu', e.patientId);
    return r;
  });
  app.post('/api/encounters/:id/rpu/validate', async (req) => { const u = requirePerm(req, 'rpu.validate'); const e = stay(req, u, false); rpu.validateRpu(e.id, u); trace(req, u, 'validation_rpu', e.patientId); return { ok: true }; });
  app.get('/api/rpu', async (req) => { requirePerm(req, 'rpu.validate'); return { worklist: rpu.rpuWorklist(), exploitability: rpu.rpuExploitability() }; });
  app.post('/api/rpu/transmit', async (req) => { const u = requirePerm(req, 'rpu.validate'); const n = rpu.transmitRpus(u); trace(req, u, 'transmission_oscour', null, `${n} RPU`); return { transmitted: n }; });
  app.get('/api/ed/tension', async (req) => { requirePerm(req, 'bed.read'); return rpu.edTension(); });
  app.post('/api/ed/tension/publish', async (req) => {
    const u = requireUser(req);
    if (!can(u, 'bed.manage') && !(u.unit === 'URG' && u.role === 'medecin')) throw new HttpError(403, 'Réservé au gestionnaire de lits et aux médecins des urgences');
    const t = rpu.publishTension(u);
    trace(req, u, 'declaration_tension');
    return t;
  });
  app.get('/api/encounters/:id/ed-pack', async (req) => { const u = requirePerm(req, 'clinical.read'); const e = stay(req, u); return rpu.edPack(e.id); });

  /* ---------- Coding readiness (DIM) ---------- */
  app.get('/api/coding', async (req) => { requirePerm(req, 'coding.manage'); return { worklist: cod.codingWorklist(), month: cod.codingMonth() }; });
  app.get('/api/coding/:id', async (req) => {
    const u = requirePerm(req, 'coding.manage');
    const r = cod.readinessFor(P(req).id);
    if (!r) throw new HttpError(404, 'Séjour non codable');
    trace(req, u, 'consultation_codage', getEncounter(P(req).id)?.patientId ?? null);
    return { ...r, evidence: cod.evidenceFor(P(req).id), acts: cod.ACTS, diagnoses: rpu.DIAGNOSES };
  });
  app.post('/api/coding/:id', async (req) => {
    const u = requirePerm(req, 'coding.manage');
    const b = B(req);
    cod.codeStay(P(req).id, { dp: b.dp, das: b.das ?? [], acts: b.acts ?? [] }, u);
    trace(req, u, 'codage_sejour', getEncounter(P(req).id)?.patientId ?? null);
    return { ok: true };
  });
  app.get('/api/coding/:id/record', async (req) => { const u = requirePerm(req, 'coding.manage'); trace(req, u, 'export_rss_preuves', getEncounter(P(req).id)?.patientId ?? null); return cod.stayRecord(P(req).id); });

  /* ---------- Indicator factory ---------- */
  app.get('/api/indicators', async (req) => { requirePerm(req, 'quality.read'); return ind.computeIndicators(Math.min(90, Number((req.query as Body).days ?? 30) || 30)); });
  app.get('/api/indicators/reports', async (req) => { requirePerm(req, 'quality.read'); return ind.listReports(); });
  app.post('/api/indicators/sign', async (req) => { const u = requirePerm(req, 'quality.manage'); const id = ind.signReport(u); trace(req, u, 'signature_rapport_indicateurs'); return { id }; });
  app.get('/api/indicators/reports/:id/print', async (req, reply) => {
    requirePerm(req, 'quality.read');
    const r = ind.getReport(P(req).id);
    if (!r) throw new HttpError(404, 'Rapport introuvable');
    reply.type('text/html; charset=utf-8');
    return reportHtml(r);
  });

  void emit;
}

const esc = (v: unknown) => String(v ?? '—').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
function reportHtml(r: { period: string; data: any; hash: string; signed_by: string; signed_at: string; integrity: boolean }) {
  const d = r.data;
  const row = (l: string, v: unknown, unit = '') => `<tr><th>${esc(l)}</th><td>${v === null || v === undefined ? '—' : esc(v)}${v === null || v === undefined ? '' : unit}</td></tr>`;
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Indicateurs ${esc(r.period)}</title><link rel="stylesheet" href="/print.css"></head><body><article class="doc">
  <h2>Rapport d'indicateurs — ${esc(r.period)}</h2><p class="ref">Calculé automatiquement depuis les horodatages et les données structurées (${esc(d.period.from)} → ${esc(d.period.to)}). Signé par ${esc(r.signed_by)} le ${new Date(r.signed_at).toLocaleString('fr-FR')}.</p>
  <h3>Lettres de liaison</h3><table class="kv">${row('Séjours analysés', d.lettres.stays)}${row('Score moyen des critères', d.lettres.score, ' / 100')}${d.lettres.criteria.map((c: any) => row(c.label, c.rate, ' %')).join('')}</table>
  <h3>Flux</h3><table class="kv">${row('Séjours avec date de sortie prévisionnelle', d.flux.forecastCompleteness, ' %')}${row('Sorties avant midi', d.flux.beforeNoonRate, ' %')}${row('Délai décision → lit (médiane)', d.flux.decisionToBedMedianMin, ' min')}${row('Délai décision → lit (9e décile)', d.flux.decisionToBedP90Min, ' min')}${row('Journées évitables (patients sortants)', d.flux.avoidableDays, ' j')}</table>
  <h3>Urgences</h3><table class="kv">${row('Délai médian demande → réponse d\'avis', d.urgences.opinionMedianMin, ' min')}${row('Avis rédigés par le spécialiste', d.urgences.opinionWrittenRate, ' %')}${row('Patients avec médecin référent', d.urgences.ownerRate, ' %')}${row('RPU exploitables (motif et mode de sortie)', d.urgences.rpu.rate, ' %')}</table>
  <h3>Bloc opératoire</h3><table class="kv">${row('Taux d\'occupation des vacations', d.bloc.occupancyRate, ' %')}${row('Démarrages tardifs (> 15 min)', d.bloc.lateStartRate, ' %')}${row('Débordements', d.bloc.overrunRate, ' %')}${row('Fins précoces (> 1 h)', d.bloc.earlyFinishRate, ' %')}${row('Annulations', d.bloc.cancellationRate, ' %')}${row('Reprogrammations', d.bloc.reprogrammings)}</table>
  <h3>Facturation et codage</h3><table class="kv">${row('Taux de rejet', d.facturation.rejectionRate, ' %')}${row('Délai médian sortie → facture', d.facturation.billingDelayMedianDays, ' j')}${row('Exhaustivité PMSI du mois', d.codage.exhaustiveness, ' %')}</table>
  <footer class="doc-foot">Empreinte SHA-256 du contenu signé : ${esc(r.hash)} — ${r.integrity ? 'intégrité vérifiée' : 'INTÉGRITÉ ROMPUE'}</footer></article></body></html>`;
}
