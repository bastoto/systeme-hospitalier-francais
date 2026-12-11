// End-to-end check of multi-instance replication, without any external service:
// starts an in-memory Redis, two platform instances, writes through one, reads through the
// other, then starts a third instance from an empty disk and checks that it rebuilds the same
// state from the shared log.
//   node scripts/replication-check.mjs         Redis reached through the REST API (KV_REST_API_URL)
//   node scripts/replication-check.mjs --tcp   Redis reached through the native protocol (REDIS_URL)
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'shf-repl-'));
const tcp = process.argv.includes('--tcp');
const procs = [];
const fail = (m) => { console.error('ÉCHEC :', m); cleanup(1); };
function cleanup(code = 0) { for (const p of procs) p.kill(); setTimeout(() => process.exit(code), 300); }

/* ---------- In-memory Redis (only the commands the platform uses) ---------- */
const store = new Map();
const exp = new Map();
const alive = (k) => { if (exp.has(k) && exp.get(k) < Date.now()) { store.delete(k); exp.delete(k); } return store.has(k); };
function exec(cmd, a) {
  switch (cmd.toUpperCase()) {
    case 'SET': {
      if (a.includes('NX') && alive(a[0])) return null;
      store.set(a[0], a[1]);
      if (a.includes('PX')) exp.set(a[0], Date.now() + Number(a[a.indexOf('PX') + 1]));
      return 'OK';
    }
    case 'GET': return alive(a[0]) ? store.get(a[0]) : null;
    case 'DEL': return store.delete(a[0]) ? 1 : 0;
    case 'INCR': { const v = Number(alive(a[0]) ? store.get(a[0]) : 0) + 1; store.set(a[0], String(v)); return v; }
    case 'RPUSH': { const l = store.get(a[0]) ?? []; l.push(...a.slice(1)); store.set(a[0], l); return l.length; }
    case 'LRANGE': { const l = store.get(a[0]) ?? []; const e = Number(a[2]); return l.slice(Number(a[1]), e === -1 ? undefined : e + 1); }
    default: return 'OK'; // HELLO, CLIENT SETINFO, SELECT… sent by clients when they connect
  }
}

// RESP (native Redis protocol) encoding and decoding.
const CRLF = '\r\n';
function encode(v) {
  if (v === null) return `$-1${CRLF}`;
  if (typeof v === 'number') return `:${v}${CRLF}`;
  if (Array.isArray(v)) return `*${v.length}${CRLF}${v.map(encode).join('')}`;
  if (v === 'OK') return `+OK${CRLF}`;
  return `$${Buffer.byteLength(v)}${CRLF}${v}${CRLF}`;
}
function decode(buf) { // one command (array of bulk strings) or null if incomplete
  if (buf[0] !== 42) return null;
  const head = buf.indexOf(CRLF);
  if (head < 0) return null;
  const n = Number(buf.subarray(1, head).toString());
  let pos = head + 2;
  const args = [];
  for (let k = 0; k < n; k++) {
    const eol = buf.indexOf(CRLF, pos);
    if (eol < 0) return null;
    const len = Number(buf.subarray(pos + 1, eol).toString());
    if (buf.length < eol + 2 + len + 2) return null;
    args.push(buf.subarray(eol + 2, eol + 2 + len).toString());
    pos = eol + 2 + len + 2;
  }
  return { args, rest: buf.subarray(pos) };
}

const redis = tcp
  ? net.createServer((sock) => {
      let buf = Buffer.alloc(0);
      sock.on('error', () => {}); // instances are killed at the end of the check
      sock.on('data', (d) => {
        buf = Buffer.concat([buf, d]);
        for (let m = decode(buf); m; m = decode(buf)) {
          buf = m.rest;
          const [cmd, ...a] = m.args;
          sock.write(encode(exec(cmd, a)));
        }
      });
    })
  : http.createServer((req, res) => {
      let b = '';
      req.on('data', (c) => (b += c));
      req.on('end', () => { const [cmd, ...a] = JSON.parse(b); res.end(JSON.stringify({ result: exec(cmd, a) })); });
    });
await new Promise((r) => redis.listen(0, '127.0.0.1', r));
const port = redis.address().port;
const redisEnv = tcp ? { REDIS_URL: `redis://127.0.0.1:${port}` } : { KV_REST_API_URL: `http://127.0.0.1:${port}`, KV_REST_API_TOKEN: 'test' };
console.log(`Transport testé : ${tcp ? 'REDIS_URL (protocole natif)' : 'API REST'}`);

/* ---------- Platform instances ---------- */
const keyring = JSON.stringify({ active: 'k1', keys: { k1: crypto.randomBytes(32).toString('base64') }, root: crypto.randomBytes(32).toString('base64') });

async function instance(name, p) {
  const proc = spawn(process.execPath, ['server.ts'], {
    cwd: root, stdio: 'ignore',
    env: { ...process.env, PORT: String(p), DATA_DIR: path.join(tmp, name), SHF_KEYRING: keyring, ...redisEnv },
  });
  procs.push(proc);
  const base = `http://127.0.0.1:${p}`;
  for (let i = 0; i < 100; i++) { try { await fetch(`${base}/api/demo-users`); return base; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  fail(`${name} ne démarre pas`);
}

const cookies = new Map();
async function call(base, who, method, url, body) {
  const r = await fetch(base + url, { method, headers: { 'x-requested-with': 'shf', 'content-type': 'application/json', cookie: cookies.get(who) ?? '' }, body: body ? JSON.stringify(body) : undefined });
  const set = r.headers.get('set-cookie');
  if (set) cookies.set(who, set.split(';')[0]);
  return { status: r.status, json: await r.json().catch(() => null) };
}

const offset = tcp ? 10 : 0;
const A = await instance('A', 3201 + offset);
const B = await instance('B', 3202 + offset);
await call(A, 'u', 'POST', '/api/login', { username: 'accueil', password: 'demo' });
const mixed = await Promise.all(Array.from({ length: 20 }, (_, i) => call(i % 2 ? A : B, 'u', 'GET', '/api/me')));
if (mixed.some((r) => r.status !== 200)) fail('session non reconnue sur une autre instance');
console.log('✓ session créée sur A reconnue sur A et B (20 requêtes parallèles)');
const created = await call(B, 'u', 'POST', '/api/patients', { identity: { birthName: 'REPLICA', givenNames: 'Test', sex: 'F', birthDate: '1990-01-02' }, source: 'saisie' });
const onA = await call(A, 'u', 'GET', `/api/patients/${created.json.patient.id}`);
if (onA.status !== 200) fail('patient créé sur B introuvable sur A');
console.log('✓ patient créé sur B lisible sur A');
const C = await instance('C', 3203 + offset);
const onC = await call(C, 'u', 'GET', `/api/patients/${created.json.patient.id}`);
if (onC.status !== 200 || onC.json.ipp !== onA.json.ipp) fail('nouvelle instance non reconstruite depuis le journal');
console.log('✓ nouvelle instance (disque vide) reconstruite depuis le journal partagé');
await call(C, 'r', 'POST', '/api/login', { username: 'rssi', password: 'demo' });
for (const [n, base] of [['A', A], ['B', B], ['C', C]]) {
  const v = await call(base, 'r', 'GET', '/api/audit/verify');
  if (!v.json?.ok) fail(`journal d'audit incohérent sur ${n}`);
}
console.log('✓ journal d\'audit chaîné identique et intègre sur les trois instances');
console.log('Réplication : OK');
cleanup(0);
