import fs from 'node:fs';
import path from 'node:path';
import type Fastify from 'fastify';
import type { FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import { config } from './config.ts';
import { get, startRecording, stopRecording } from './db.ts';
import { COOKIE, HttpError, sessionUser } from './auth.ts';
import { registerApi } from './api.ts';
import { registerPhase1 } from './api-phase1.ts';
import { registerPhase2 } from './api-phase2.ts';
import { registerPhase3 } from './api-phase3.ts';
import './workflows.ts';
import { seed, seedIfEmpty, seedIsCurrent } from './seed.ts';
import { isEmpty, lockAndSync, publishAndRelease, releaseLock, replicationKind, replicationOn, resetShared } from './replication.ts';

declare module 'fastify' {
  interface FastifyRequest { lockToken?: string }
}

/**
 * Builds the platform synchronously (the Fastify factory is injected by the entrypoint, server.ts).
 * Demo-data seeding runs in the background; requests wait for it before being served.
 */
export function buildApp(createFastify: typeof Fastify) {
console.log('  Démarrage de la plateforme…');
// Without replication the local database is the only one: seed it once at start-up.
// With replication, seeding happens inside the first request, under the global lock.
const ready = replicationOn ? Promise.resolve() : seedIfEmpty().catch((e) => { console.error('Échec de l\'initialisation', e); throw e; });
if (replicationOn) console.log(`  Réplication active (journal partagé : ${replicationKind})`);

const app = createFastify({ logger: { level: config.production ? 'info' : 'warn' }, bodyLimit: 1_048_576, trustProxy: config.production });

app.register(cookie);

// Keep the raw body: device events are verified against the exact bytes that were signed.
app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
  (req as FastifyRequest & { rawBody?: string }).rawBody = body as string;
  try { done(null, body ? JSON.parse(body as string) : {}); } catch { done(new HttpError(400, 'JSON invalide'), undefined); }
});

const DEVICE_ROUTES = ['/api/device/'];
const PUBLIC_ROUTES = ['/api/login', '/api/demo-users'];

app.addHook('onRequest', async (req) => {
  await ready;
  if (!req.url.startsWith('/api/')) return;
  if (replicationOn) {
    try {
      req.lockToken = await lockAndSync();
      // A deployment with newer demo data resets the shared database once.
      if (!isEmpty() && !seedIsCurrent()) await resetShared();
      startRecording();
      if (isEmpty()) await seed();
    } catch (e) {
      stopRecording();
      if (req.lockToken) await releaseLock(req.lockToken).catch(() => {});
      req.lockToken = undefined;
      console.error('Synchronisation impossible', e);
      throw e instanceof HttpError ? e : new HttpError(503, 'Synchronisation des données impossible, réessayez.');
    }
  }
  req.user = sessionUser(req.cookies[COOKIE]) ?? undefined;
  const isDevice = DEVICE_ROUTES.some((r) => req.url.startsWith(r));
  // CSRF defence in depth (cookies are already SameSite=Strict): state-changing browser calls
  // must carry a custom header that cross-site forms cannot set.
  if (!isDevice && req.method !== 'GET' && req.method !== 'HEAD' && req.headers['x-requested-with'] !== 'shf') {
    throw new HttpError(403, 'Requête refusée (en-tête anti-CSRF manquant)');
  }
  if (!isDevice && !PUBLIC_ROUTES.includes(req.url.split('?')[0]) && req.url !== '/api/logout' && !req.user) {
    throw new HttpError(401, 'Session expirée ou absente');
  }
});

app.addHook('onSend', async (req, reply, payload) => {
  reply.header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");
  reply.header('X-Content-Type-Options', 'nosniff');
  reply.header('Referrer-Policy', 'no-referrer');
  reply.header('X-Frame-Options', 'DENY');
  reply.header('Cross-Origin-Opener-Policy', 'same-origin');
  reply.header('Cross-Origin-Resource-Policy', 'same-origin');
  reply.header('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(), payment=()');
  if (config.production) reply.header('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
  await finishReplication(req);
  return payload;
});

// Safety net: release the lock even if the response was never sent (aborted request).
app.addHook('onResponse', async (req) => { await finishReplication(req); });
app.addHook('onRequestAbort', async (req) => { await finishReplication(req); });

async function finishReplication(req: FastifyRequest) {
  const token = req.lockToken;
  if (!token) return;
  req.lockToken = undefined;
  try {
    await publishAndRelease(token, stopRecording());
  } catch (e) {
    console.error('Publication des écritures impossible', e);
  }
}

app.setErrorHandler((err, req, reply) => {
  if (err instanceof HttpError) return reply.code(err.status).send({ error: err.message });
  const e = err as Error & { statusCode?: number; code?: string };
  if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ error: e.message });
  if (e.code?.startsWith('ERR_SQLITE') || e.name === 'TypeError' || e.name === 'SyntaxError') {
    req.log.error(err);
    return reply.code(500).send({ error: 'Erreur interne' });
  }
  // Domain rule violations are thrown as plain Errors with a user-facing French message.
  return reply.code(400).send({ error: e.message });
});

registerApi(app);
registerPhase1(app);
registerPhase2(app);
registerPhase3(app);

// Built web app. Read from public/ when present, otherwise from the copy embedded at build time
// (serverless hosts). A tiny handler instead of a plugin: path traversal is explicitly refused.
const dist = path.join(config.root, 'public');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff' };
let embedded: Promise<Record<string, string> | null> | null = null;
const loadEmbedded = () => (embedded ??= import('./generated/static-files.ts').then((m) => m.files as Record<string, string>).catch(() => null));

async function readStatic(rel: string): Promise<Buffer | null> {
  const file = path.resolve(dist, rel);
  if (file.startsWith(dist + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return fs.readFileSync(file);
  const emb = await loadEmbedded();
  return emb && Object.hasOwn(emb, rel) ? Buffer.from(emb[rel], 'base64') : null;
}

app.setNotFoundHandler(async (req, reply) => {
  if (req.url.startsWith('/api/') || (req.method !== 'GET' && req.method !== 'HEAD')) return reply.code(404).send({ error: 'Route inconnue' });
  let rel = path.posix.normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^\/+/, '') || 'index.html';
  let body = rel.includes('..') ? null : await readStatic(rel);
  if (!body) { rel = 'index.html'; body = await readStatic(rel); }
  if (!body) return reply.code(404).type('text/plain; charset=utf-8').send('Interface non construite : lancez npm run build');
  reply.type(TYPES[path.extname(rel)] ?? 'application/octet-stream');
  reply.header('Cache-Control', rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
  return reply.send(body);
});

return app;
}

export function logStarted() {
  const users = get<{ n: number }>('SELECT COUNT(*) AS n FROM users')?.n ?? 0;
  console.log(`\n  Plateforme hospitalière (PoC) — http://${config.host}:${config.port}`);
  console.log(`  ${users} comptes de démonstration · IA : ${config.mistral.baseUrl} (${config.mistral.model})\n`);
}
