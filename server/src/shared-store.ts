import { kv } from './kv.ts';

/**
 * Durable store shared by every server instance: a write log, its "epoch" (bumped when the demo
 * is reset) and a short global lock. Two implementations, chosen from the environment:
 *   - Turso / libSQL (preferred): TURSO_DATABASE_URL + TURSO_AUTH_TOKEN (or LIBSQL_URL + LIBSQL_AUTH_TOKEN).
 *     libSQL is SQLite, like each instance's local database. It can also be self-hosted (sqld)
 *     on certified health-data infrastructure.
 *   - Redis: REDIS_URL, or KV_REST_API_URL + KV_REST_API_TOKEN (see kv.ts).
 * Cursors are opaque positions in the log: an index for Redis, the last sequence number for Turso.
 */
export interface SharedStore {
  kind: string;
  acquire(token: string, ttlMs: number): Promise<boolean>;
  release(token: string): Promise<void>;
  epoch(): Promise<string | null>;
  read(cursor: number): Promise<{ entries: string[]; cursor: number }>;
  append(entries: string[]): Promise<number>;
  reset(): Promise<string>;
  /** Optional fast paths, one network round trip each (used when available). */
  acquireAndRead?(token: string, ttlMs: number, cursor: number): Promise<{ acquired: boolean; epoch: string | null; entries: string[]; cursor: number; complete: boolean }>;
  appendAndRelease?(entries: string[], token: string): Promise<number | null>;
}

const PAGE = 500;
const GROUP_BYTES = 800_000;
/** Splits log entries into groups small enough for one request each. */
function groups(entries: string[]) {
  const out: string[][] = [];
  let cur: string[] = [];
  let size = 0;
  for (const e of entries) {
    if (cur.length && size + e.length >= GROUP_BYTES) { out.push(cur); cur = []; size = 0; }
    cur.push(e);
    size += e.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

/* ---------------- Turso / libSQL ---------------- */

/** Turso settings: the usual names, or any variable holding a libsql:// URL (e.g. a prefixed name
 *  created by a marketplace integration), with the token found under the same prefix. */
function tursoConfig(): { url?: string; token?: string } {
  const env = process.env;
  const url = env.TURSO_DATABASE_URL ?? env.LIBSQL_URL ?? env.TURSO_URL;
  if (url) return { url, token: env.TURSO_AUTH_TOKEN ?? env.LIBSQL_AUTH_TOKEN };
  const key = Object.keys(env).find((k) => env[k]?.startsWith('libsql://'));
  if (!key) return {};
  const prefix = key.replace(/(DATABASE_)?URL$/, '');
  return { url: env[key], token: env[`${prefix}AUTH_TOKEN`] ?? env[`${prefix}TOKEN`] ?? env.TURSO_AUTH_TOKEN };
}
const { url: tursoUrl, token: tursoToken } = tursoConfig();

type Sql = { sql: string; args?: (string | number | null)[] };
type LibsqlClient = {
  execute(s: Sql | string): Promise<{ rows: Record<string, unknown>[]; rowsAffected: number; lastInsertRowid?: bigint | number }>;
  batch(s: (Sql | string)[], mode: 'write' | 'read'): Promise<{ rows: Record<string, unknown>[]; rowsAffected: number; lastInsertRowid?: bigint | number }[]>;
};

function tursoStore(url: string, token: string | undefined): SharedStore {
  let ready: Promise<LibsqlClient> | null = null;
  const client = () => (ready ??= (async () => {
    // Remote databases go through the pure-JS web client (no native module on serverless hosts);
    // local "file:" databases (tests) through the Node client.
    const mod = url.startsWith('file:') ? await import('@libsql/client') : await import('@libsql/client/web');
    const c = mod.createClient({ url, authToken: token, intMode: 'number' }) as unknown as LibsqlClient;
    await c.batch([
      'CREATE TABLE IF NOT EXISTS shf_log (seq INTEGER PRIMARY KEY, batch TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS shf_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      'CREATE TABLE IF NOT EXISTS shf_lock (id INTEGER PRIMARY KEY CHECK (id = 1), token TEXT, expires_at INTEGER NOT NULL DEFAULT 0)',
      'INSERT OR IGNORE INTO shf_lock(id, token, expires_at) VALUES (1, NULL, 0)',
    ], 'write');
    return c;
  })().catch((e) => { ready = null; throw e; }));

  const lockSql = (tok: string, ttlMs: number): Sql => {
    const now = Date.now();
    return { sql: 'UPDATE shf_lock SET token = ?, expires_at = ? WHERE id = 1 AND (token IS NULL OR expires_at < ?)', args: [tok, now + ttlMs, now] };
  };
  const releaseSql = (tok: string): Sql => ({ sql: 'UPDATE shf_lock SET token = NULL, expires_at = 0 WHERE id = 1 AND token = ?', args: [tok] });
  const epochSql = "SELECT value FROM shf_meta WHERE key = 'epoch'";
  const pageSql = (cursor: number): Sql => ({ sql: `SELECT seq, batch FROM shf_log WHERE seq > ? ORDER BY seq LIMIT ${PAGE}`, args: [cursor] });
  const insertSql = (e: string): Sql => ({ sql: 'INSERT INTO shf_log(batch) VALUES (?)', args: [e] });

  const store: SharedStore = {
    kind: 'turso',
    async acquire(tok, ttlMs) {
      return (await (await client()).execute(lockSql(tok, ttlMs))).rowsAffected === 1;
    },
    async release(tok) {
      await (await client()).execute(releaseSql(tok));
    },
    async epoch() {
      const r = await (await client()).execute(epochSql);
      return r.rows.length ? String(r.rows[0].value) : null;
    },
    async read(cursor) {
      const c = await client();
      const entries: string[] = [];
      for (;;) {
        const r = await c.execute(pageSql(cursor));
        for (const row of r.rows) { entries.push(String(row.batch)); cursor = Number(row.seq); }
        if (r.rows.length < PAGE) return { entries, cursor };
      }
    },
    async append(entries) {
      const c = await client();
      let last = 0;
      for (const g of groups(entries)) {
        const res = await c.batch(g.map(insertSql), 'write');
        last = Number(res[res.length - 1].lastInsertRowid);
      }
      return last;
    },
    // Lock, epoch and first page of new entries in one atomic request.
    async acquireAndRead(tok, ttlMs, cursor) {
      const [lock, ep, page] = await (await client()).batch([lockSql(tok, ttlMs), epochSql, pageSql(cursor)], 'write');
      const entries: string[] = [];
      for (const row of page.rows) { entries.push(String(row.batch)); cursor = Number(row.seq); }
      return { acquired: lock.rowsAffected === 1, epoch: ep.rows.length ? String(ep.rows[0].value) : null, entries, cursor, complete: page.rows.length < PAGE };
    },
    // New entries and lock release in one atomic request (large writes are sent in several).
    async appendAndRelease(entries, tok) {
      const c = await client();
      const gs = groups(entries);
      let last: number | null = null;
      for (let i = 0; i < gs.length - 1; i++) {
        const res = await c.batch(gs[i].map(insertSql), 'write');
        last = Number(res[res.length - 1].lastInsertRowid);
      }
      const tail = gs.length ? gs[gs.length - 1].map(insertSql) : [];
      const res = await c.batch([...tail, releaseSql(tok)], 'write');
      if (tail.length) last = Number(res[tail.length - 1].lastInsertRowid);
      return last;
    },
    async reset() {
      const c = await client();
      const res = await c.batch([
        "INSERT INTO shf_meta(key, value) VALUES ('epoch', '1') ON CONFLICT(key) DO UPDATE SET value = CAST(value AS INTEGER) + 1",
        'DELETE FROM shf_log',
        "SELECT value FROM shf_meta WHERE key = 'epoch'",
      ], 'write');
      return String(res[2].rows[0].value);
    },
  };
  return store;
}

/* ---------------- Redis ---------------- */

function redisStore(): SharedStore {
  const LOCK = 'shf:lock', LOG = 'shf:log', EPOCH = 'shf:epoch';
  return {
    kind: `redis-${kv!.kind}`,
    async acquire(tok, ttlMs) { return (await kv!.cmd(['SET', LOCK, tok, 'NX', 'PX', ttlMs])) === 'OK'; },
    async release(tok) { if ((await kv!.cmd(['GET', LOCK])) === tok) await kv!.cmd(['DEL', LOCK]); },
    async epoch() { return (await kv!.cmd(['GET', EPOCH])) as string | null; },
    async read(cursor) {
      const entries = (await kv!.cmd(['LRANGE', LOG, cursor, -1])) as string[];
      return { entries, cursor: cursor + entries.length };
    },
    async append(entries) { return Number(await kv!.cmd(['RPUSH', LOG, ...entries])); },
    async reset() {
      const e = String(await kv!.cmd(['INCR', EPOCH]));
      await kv!.cmd(['DEL', LOG]);
      return e;
    },
  };
}

export const store: SharedStore | null = tursoUrl ? tursoStore(tursoUrl, tursoToken) : kv ? redisStore() : null;
