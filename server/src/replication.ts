import crypto from 'node:crypto';
import { applyRecorded, raw, type Recorded } from './db.ts';
import { store } from './shared-store.ts';
import { HttpError } from './auth.ts';

/**
 * Replication for serverless hosting (several short-lived instances, no shared disk).
 *
 * Each instance keeps its own SQLite copy. A shared, durable store (Turso / libSQL, or Redis)
 * holds an append-only log of the write statements of every request. An API request:
 *   1. takes a short global lock (so writes are applied in one single order everywhere),
 *   2. replays the log entries this instance has not applied yet,
 *   3. runs normally while its writes are recorded,
 *   4. appends its writes to the log and releases the lock before the response is sent.
 * Every instance therefore sees the same patients, sessions and audit trail, and the data
 * survives restarts. When the log grows too long the demo is reset (new "epoch"): every
 * instance wipes its copy and starts again.
 */
export const replicationOn = Boolean(store);
export const replicationKind = store?.kind ?? null;

const LOCK_TTL_MS = 30_000;
const MAX_LOG_ENTRIES = 8_000;
const CHUNK_BYTES = 200_000;

let cursor = 0;   // position in the shared log
let applied = 0;  // entries applied in the current epoch
let epoch: string | null | undefined; // undefined: this instance has never synced

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const releaseLock = (token: string) => store!.release(token);

/**
 * Takes the global lock and brings the local copy up to date. With Turso this is a single
 * round trip in the common case (lock, epoch and new entries read in one atomic request).
 */
export async function lockAndSync(): Promise<string> {
  const token = crypto.randomBytes(12).toString('hex');
  const deadline = Date.now() + 20_000;
  for (let i = 0; ; i++) {
    let acquired = false;
    try {
      if (store!.acquireAndRead) {
        const r = await store!.acquireAndRead(token, LOCK_TTL_MS, cursor);
        acquired = r.acquired;
        if (acquired) {
          if (r.epoch !== epoch) {
            wipeLocal();
            epoch = r.epoch;
            applyEntries((await store!.read(0)));
          } else {
            applyEntries(r);
            if (!r.complete) applyEntries(await store!.read(cursor));
          }
          await maybeReset();
        }
      } else if (await store!.acquire(token, LOCK_TTL_MS)) {
        acquired = true;
        await syncFromLog();
      }
    } catch (e) {
      if (acquired) await releaseLock(token).catch(() => {});
      epoch = undefined; // local copy may be partial: rebuild it next time
      throw e;
    }
    if (acquired) return token;
    if (Date.now() > deadline) throw new HttpError(503, 'Plateforme momentanément occupée, réessayez.');
    await sleep(Math.min(20 + i * 10, 100));
  }
}

function applyEntries(r: { entries: string[]; cursor: number }) {
  for (const e of r.entries) {
    applyRecorded(JSON.parse(e) as Recorded[]);
    applied++;
  }
  cursor = r.cursor;
}

async function maybeReset() {
  if (applied > MAX_LOG_ENTRIES) {
    epoch = await store!.reset();
    wipeLocal();
  }
}

/** Publishes this request's writes and releases the lock (one round trip with Turso). */
export async function publishAndRelease(token: string, batch: Recorded[]) {
  if (!store!.appendAndRelease) {
    try { await publish(batch); } finally { await releaseLock(token); }
    return;
  }
  const chunks = toChunks(batch);
  try {
    const c = await store!.appendAndRelease(chunks, token);
    if (c !== null) { cursor = c; applied += chunks.length; }
  } catch (e) {
    epoch = undefined;
    await releaseLock(token).catch(() => {});
    throw e;
  }
}

function wipeLocal() {
  const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all() as { name: string }[];
  raw.exec('PRAGMA foreign_keys = OFF; BEGIN');
  for (const t of tables) raw.exec(`DELETE FROM "${t.name}"`);
  raw.exec('DELETE FROM sqlite_sequence; COMMIT; PRAGMA foreign_keys = ON');
  cursor = 0;
  applied = 0;
}

/** Brings the local copy up to date with the shared log. Call with the lock held. */
export async function syncFromLog() {
  const current = await store!.epoch();
  if (current !== epoch) {
    wipeLocal();
    epoch = current;
  }
  applyEntries(await store!.read(cursor));
  await maybeReset();
}

function toChunks(batch: Recorded[]) {
  const chunks: string[] = [];
  let current: Recorded[] = [];
  let size = 0;
  for (const r of batch) {
    const n = JSON.stringify(r).length;
    if (current.length && size + n > CHUNK_BYTES) { chunks.push(JSON.stringify(current)); current = []; size = 0; }
    current.push(r);
    size += n;
  }
  if (current.length) chunks.push(JSON.stringify(current));
  return chunks;
}

/** Appends this request's writes to the shared log. Call with the lock held. */
export async function publish(batch: Recorded[]) {
  if (!batch.length) return;
  const chunks = toChunks(batch);
  try {
    cursor = await store!.append(chunks);
    applied += chunks.length;
  } catch (e) {
    // The local copy now holds writes the others will never see: rebuild it from the log next time.
    epoch = undefined;
    throw e;
  }
}

/** Starts a new epoch: the shared log is cleared and every instance rebuilds from scratch. */
export async function resetShared() {
  epoch = await store!.reset();
  wipeLocal();
}

export const isEmpty = () => !(raw.prepare('SELECT 1 FROM users LIMIT 1').get());
