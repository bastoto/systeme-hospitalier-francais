import crypto from 'node:crypto';
import { applyRecorded, raw, type Recorded } from './db.ts';
import { kv } from './kv.ts';
import { HttpError } from './auth.ts';

/**
 * Replication for serverless hosting (several short-lived instances, no shared disk).
 *
 * Each instance keeps its own SQLite copy. A shared Redis holds an append-only log of the write
 * statements of every request. An API request:
 *   1. takes a short global lock (so writes are applied in one single order everywhere),
 *   2. replays the log entries this instance has not applied yet,
 *   3. runs normally while its writes are recorded,
 *   4. appends its writes to the log and releases the lock before the response is sent.
 * Every instance therefore sees the same patients, sessions and audit trail. When the log grows
 * too long the demo is reset (new "epoch"): every instance wipes its copy and starts again.
 */
export const replicationOn = Boolean(kv);

const LOCK = 'shf:lock';
const LOG = 'shf:log';
const EPOCH = 'shf:epoch';
const LOCK_TTL_MS = 30_000;
const MAX_LOG_ENTRIES = 8_000;
const CHUNK_BYTES = 200_000;

let applied = 0;
let epoch: string | null | undefined; // undefined: this instance has never synced

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function acquireLock(): Promise<string> {
  const token = crypto.randomBytes(12).toString('hex');
  const deadline = Date.now() + 20_000;
  for (let i = 0; ; i++) {
    if ((await kv!.cmd(['SET', LOCK, token, 'NX', 'PX', LOCK_TTL_MS])) === 'OK') return token;
    if (Date.now() > deadline) throw new HttpError(503, 'Plateforme momentanément occupée, réessayez.');
    await sleep(Math.min(25 + i * 10, 120));
  }
}

export async function releaseLock(token: string) {
  if ((await kv!.cmd(['GET', LOCK])) === token) await kv!.cmd(['DEL', LOCK]);
}

function wipeLocal() {
  const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[];
  raw.exec('PRAGMA foreign_keys = OFF; BEGIN');
  for (const t of tables) raw.exec(`DELETE FROM "${t.name}"`);
  raw.exec("DELETE FROM sqlite_sequence; COMMIT; PRAGMA foreign_keys = ON");
}

const encode = (batch: Recorded[]) => JSON.stringify(batch);
const decode = (s: string) => JSON.parse(s) as Recorded[];

/** Brings the local copy up to date with the shared log. Call with the lock held. */
export async function syncFromLog() {
  const current = (await kv!.cmd(['GET', EPOCH])) as string | null;
  if (current !== epoch) {
    wipeLocal();
    applied = 0;
    epoch = current;
  }
  const entries = (await kv!.cmd(['LRANGE', LOG, applied, -1])) as string[];
  for (const e of entries) {
    applyRecorded(decode(e));
    applied++;
  }
  if (applied > MAX_LOG_ENTRIES) {
    epoch = String(await kv!.cmd(['INCR', EPOCH]));
    await kv!.cmd(['DEL', LOG]);
    wipeLocal();
    applied = 0;
  }
}

/** Appends this request's writes to the shared log. Call with the lock held. */
export async function publish(batch: Recorded[]) {
  if (!batch.length) return;
  const chunks: string[] = [];
  let current: Recorded[] = [];
  let size = 0;
  for (const r of batch) {
    const n = JSON.stringify(r).length;
    if (current.length && size + n > CHUNK_BYTES) { chunks.push(encode(current)); current = []; size = 0; }
    current.push(r);
    size += n;
  }
  if (current.length) chunks.push(encode(current));
  try {
    await kv!.cmd(['RPUSH', LOG, ...chunks]);
    applied += chunks.length;
  } catch (e) {
    // The local copy now holds writes the others will never see: rebuild it from the log next time.
    epoch = undefined;
    throw e;
  }
}

export const isEmpty = () => !(raw.prepare('SELECT 1 FROM users LIMIT 1').get());
