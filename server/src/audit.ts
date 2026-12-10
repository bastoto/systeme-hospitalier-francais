import crypto from 'node:crypto';
import { all, get, now, run } from './db.ts';
import { purposeKey } from './crypto/keys.ts';

/**
 * Tamper-evident audit trail (traçabilité des accès, PGSSI-S / CSP L1110-4).
 * Each entry is chained to the previous one with an HMAC; editing or deleting any row breaks
 * every following hash. In production the chain head is also anchored periodically in a
 * write-once store (WORM) outside the database.
 */
export type AuditEntry = {
  actor: string; role?: string | null; action: string; resource?: string; resourceId?: string;
  patientId?: string | null; outcome?: 'ok' | 'refuse' | 'erreur'; detail?: string; ip?: string;
};

function digest(prev: string, e: Record<string, unknown>): string {
  const canonical = JSON.stringify(e, Object.keys(e).sort());
  return crypto.createHmac('sha256', purposeKey('audit-chain')).update(prev + canonical).digest('hex');
}

export function audit(e: AuditEntry) {
  const last = get<{ hash: string }>('SELECT hash FROM audit_log ORDER BY seq DESC LIMIT 1');
  const prev = last?.hash ?? 'GENESIS';
  const rec = {
    at: now(), actor: e.actor, role: e.role ?? null, action: e.action, resource: e.resource ?? null,
    resource_id: e.resourceId ?? null, patient_id: e.patientId ?? null, outcome: e.outcome ?? 'ok',
    detail: e.detail ?? null, ip: e.ip ?? null,
  };
  const hash = digest(prev, rec);
  run(
    `INSERT INTO audit_log(at, actor, role, action, resource, resource_id, patient_id, outcome, detail, ip, prev_hash, hash)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    rec.at, rec.actor, rec.role, rec.action, rec.resource, rec.resource_id, rec.patient_id, rec.outcome, rec.detail, rec.ip, prev, hash,
  );
}

export function verifyChain(): { ok: boolean; checked: number; brokenAt?: number } {
  const rows = all<Record<string, unknown> & { seq: number; prev_hash: string; hash: string }>('SELECT * FROM audit_log ORDER BY seq');
  let prev = 'GENESIS';
  for (const r of rows) {
    const rec = {
      at: r.at, actor: r.actor, role: r.role, action: r.action, resource: r.resource, resource_id: r.resource_id,
      patient_id: r.patient_id, outcome: r.outcome, detail: r.detail, ip: r.ip,
    };
    if (r.prev_hash !== prev || digest(prev, rec) !== r.hash) return { ok: false, checked: rows.length, brokenAt: r.seq };
    prev = r.hash;
  }
  return { ok: true, checked: rows.length };
}
