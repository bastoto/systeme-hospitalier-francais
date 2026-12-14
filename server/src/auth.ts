import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from './config.ts';
import { all, get, now, run } from './db.ts';
import { purposeKey } from './crypto/keys.ts';
import { audit } from './audit.ts';

/* ---------- Roles and permissions (RBAC) ---------- */

export const ROLES = {
  accueil: { label: "Agent d'accueil / bureau des entrées", perms: ['patient.read', 'patient.write', 'coverage.write', 'encounter.create', 'document.admin', 'bed.read'] },
  ioa: { label: "Infirmier(ère) d'accueil et d'orientation (IOA)", perms: ['patient.read', 'patient.write', 'encounter.create', 'encounter.triage', 'clinical.read', 'clinical.write', 'bed.read', 'bed.update', 'bed.request', 'document.admin', 'rpu.write', 'blood.handle'] },
  infirmier: { label: 'Infirmier(ère) de service', perms: ['patient.read', 'clinical.read', 'clinical.write', 'bed.read', 'bed.update', 'bed.request', 'document.admin', 'transport.order', 'blood.handle', 'dictation.use', 'orientation.checklist'] },
  medecin: { label: 'Médecin', perms: ['patient.read', 'clinical.read', 'clinical.write', 'encounter.discharge', 'encounter.transfer', 'document.admin', 'document.clinical', 'document.validate', 'document.send', 'bed.read', 'bed.update', 'bed.request', 'ai.use', 'transport.prescribe', 'transport.order', 'theatre.request', 'imaging.request', 'blood.prescribe', 'rpu.write', 'rcp.write', 'eigs.draft', 'dictation.use', 'orientation.medical', 'orientation.checklist', 'reconcile.decide'] },
  secretaire: { label: 'Secrétaire médicale', perms: ['patient.read', 'document.admin', 'document.clinical', 'document.send', 'bed.read', 'ai.use', 'transport.order', 'theatre.program', 'rcp.register', 'orientation.checklist'] },
  gestionnaire_lits: { label: 'Gestionnaire de lits / bed manager', perms: ['patient.read', 'bed.read', 'bed.update', 'bed.manage', 'device.manage', 'encounter.transfer', 'transport.order'] },
  identitovigilance: { label: "Cellule d'identitovigilance", perms: ['patient.read', 'patient.write', 'patient.merge'] },
  dim: { label: "Médecin DIM (information médicale)", perms: ['patient.read', 'clinical.read', 'report.read', 'bed.read', 'coding.manage', 'rpu.validate', 'quality.read'] },
  rssi: { label: 'RSSI / DPO', perms: ['audit.read', 'security.read', 'report.read', 'quality.read'] },
  pharmacien: { label: 'Pharmacien(ne) hospitalier(ère)', perms: ['patient.read', 'clinical.read', 'document.admin', 'document.clinical', 'document.send', 'reconcile.manage'] },
  cadre: { label: 'Cadre de santé', perms: ['patient.read', 'bed.read', 'bed.update', 'roster.manage', 'transport.order', 'theatre.program', 'quality.read'] },
  qualite: { label: 'Responsable qualité et gestion des risques', perms: ['quality.read', 'quality.manage', 'report.read'] },
  assistant_social: { label: 'Assistant(e) de service social', perms: ['patient.read', 'document.admin', 'bed.read', 'orientation.social', 'orientation.checklist'] },
  sage_femme: { label: 'Sage-femme', perms: ['patient.read', 'patient.write', 'encounter.create', 'clinical.read', 'clinical.write', 'document.admin', 'document.clinical', 'document.validate', 'bed.read', 'bed.update', 'bed.request', 'birth.declare', 'dictation.use'] },
} as const;

export type Role = keyof typeof ROLES;
export type User = { id: string; username: string; display_name: string; role: Role; unit: string | null; rpps: string | null };

export function can(user: User, perm: string): boolean {
  return (ROLES[user.role]?.perms as readonly string[]).includes(perm);
}

/* ---------- Passwords (scrypt) ---------- */

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `scrypt$15$${salt.toString('base64')}$${h.toString('base64')}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [, n, salt, hash] = stored.split('$');
  const h = crypto.scryptSync(pw, Buffer.from(salt, 'base64'), 32, { N: 1 << Number(n), r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return crypto.timingSafeEqual(h, Buffer.from(hash, 'base64'));
}

/* ---------- Sessions ---------- */

export const COOKIE = config.production ? '__Host-shf' : 'shf_session';
const tokenHash = (t: string) => crypto.createHmac('sha256', purposeKey('session')).update(t).digest('hex');

export function createSession(userId: string, ip: string): string {
  const token = crypto.randomBytes(32).toString('base64url');
  const t = Date.now();
  run('INSERT INTO sessions(token_hash, user_id, created_at, last_seen, ip) VALUES (?,?,?,?,?)', tokenHash(token), userId, t, t, ip);
  return token;
}

export function destroySession(token: string) {
  run('DELETE FROM sessions WHERE token_hash = ?', tokenHash(token));
}

export function sessionUser(token: string | undefined): User | null {
  if (!token) return null;
  const s = get<{ token_hash: string; user_id: string; created_at: number; last_seen: number }>('SELECT * FROM sessions WHERE token_hash = ?', tokenHash(token));
  if (!s) return null;
  const t = Date.now();
  if (t - s.last_seen > config.session.idleMinutes * 60_000 || t - s.created_at > config.session.maxHours * 3_600_000) {
    run('DELETE FROM sessions WHERE token_hash = ?', s.token_hash);
    return null;
  }
  // Refresh at most once a minute: keeps the idle timeout accurate without a write per request.
  if (t - s.last_seen > 60_000) run('UPDATE sessions SET last_seen = ? WHERE token_hash = ?', t, s.token_hash);
  return get<User>('SELECT id, username, display_name, role, unit, rpps FROM users WHERE id = ? AND active = 1', s.user_id) ?? null;
}

/* ---------- Login throttling ---------- */

const failures = new Map<string, { n: number; until: number }>();
export function loginAllowed(key: string): boolean {
  const f = failures.get(key);
  return !f || f.until < Date.now();
}
export function loginFailed(key: string) {
  const f = failures.get(key) ?? { n: 0, until: 0 };
  f.n += 1;
  if (f.n >= 5) f.until = Date.now() + Math.min(15 * 60_000, 30_000 * 2 ** (f.n - 5));
  failures.set(key, f);
}
export const loginSucceeded = (key: string) => failures.delete(key);

/* ---------- Request helpers ---------- */

declare module 'fastify' {
  interface FastifyRequest { user?: User }
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

export function requireUser(req: FastifyRequest): User {
  if (!req.user) throw new HttpError(401, 'Authentification requise');
  return req.user;
}

export function requirePerm(req: FastifyRequest, perm: string): User {
  const u = requireUser(req);
  if (!can(u, perm)) {
    audit({ actor: u.username, role: u.role, action: `refus:${perm}`, outcome: 'refuse', ip: req.ip, detail: req.url });
    throw new HttpError(403, `Droit insuffisant (${perm})`);
  }
  return u;
}

/* ---------- Care-relationship check (ABAC) ----------
 * Clinical data is readable by a caregiver only if the patient has an active stay in the
 * caregiver's unit, or after a justified, time-limited and audited "bris de glace".
 */
export function hasCareRelationship(user: User, patientId: string): boolean {
  if (user.unit === null) return true;
  const enc = get('SELECT 1 FROM encounters WHERE patient_id = ? AND unit = ? AND status != ? LIMIT 1', patientId, user.unit, 'sorti');
  if (enc) return true;
  // A specialist opinion requested from the user's unit opens the record while it is open (and 24 h after).
  const op = get("SELECT 1 FROM opinion_requests WHERE unit = ? AND patient_id = ? AND (status = 'demande' OR answered_at > ?)", user.unit, patientId, new Date(Date.now() - 86_400_000).toISOString());
  if (op) return true;
  // Theatre team: patients with an operation programmed or done in the last 7 days.
  if (user.unit === 'BLOC' && get("SELECT 1 FROM theatre_cases WHERE patient_id = ? AND status IN ('demande','programmee','realisee') AND created_at > ?", patientId, new Date(Date.now() - 30 * 86_400_000).toISOString())) return true;
  // Imaging: patients with an imaging request not closed more than 24 h ago.
  if (user.unit === 'IMG' && get("SELECT 1 FROM imaging_requests WHERE patient_id = ? AND (report_at IS NULL OR report_at > ?)", patientId, new Date(Date.now() - 86_400_000).toISOString())) return true;
  const g = get('SELECT 1 FROM access_grants WHERE user_id = ? AND patient_id = ? AND expires_at > ?', user.id, patientId, Date.now());
  return Boolean(g);
}

export function requireClinicalAccess(req: FastifyRequest, patientId: string, write = false): User {
  const u = requirePerm(req, write ? 'clinical.write' : 'clinical.read');
  if (!hasCareRelationship(u, patientId)) {
    audit({ actor: u.username, role: u.role, action: 'refus:hors_equipe_de_soins', patientId, outcome: 'refuse', ip: req.ip });
    throw new HttpError(403, 'Patient hors de votre équipe de soins. Accès possible par bris de glace motivé.');
  }
  return u;
}

export function grantBreakGlass(user: User, patientId: string, reason: string, ip: string) {
  const id = crypto.randomUUID();
  run('INSERT INTO access_grants(id, user_id, patient_id, reason, granted_at, expires_at) VALUES (?,?,?,?,?,?)', id, user.id, patientId, reason, now(), Date.now() + 3_600_000);
  audit({ actor: user.username, role: user.role, action: 'bris_de_glace', patientId, detail: reason, ip });
  return id;
}

export function listUsersForDemo() {
  return all<{ username: string; display_name: string; role: Role; unit: string | null }>('SELECT username, display_name, role, unit FROM users WHERE active = 1 ORDER BY role, username')
    .map((u) => ({ ...u, roleLabel: ROLES[u.role].label }));
}

export function sendError(reply: FastifyReply, e: unknown) {
  if (e instanceof HttpError) return reply.code(e.status).send({ error: e.message });
  throw e;
}
