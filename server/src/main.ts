import fs from 'node:fs';
import path from 'node:path';
import type Fastify from 'fastify';
import type { FastifyRequest } from 'fastify';
import cookie from '@fastify/cookie';
import { config } from './config.ts';
import { get } from './db.ts';
import { COOKIE, HttpError, sessionUser } from './auth.ts';
import { registerApi } from './api.ts';
import './workflows.ts';
import { seedIfEmpty } from './seed.ts';

/**
 * Builds the platform synchronously (the Fastify factory is injected by the entrypoint, server.ts).
 * Demo-data seeding runs in the background; requests wait for it before being served.
 */
export function buildApp(createFastify: typeof Fastify) {
console.log('  Démarrage de la plateforme…');
const ready = seedIfEmpty().catch((e) => { console.error('Échec de l\'initialisation', e); throw e; });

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
  reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  if (config.production) reply.header('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
  return payload;
});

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

// Built web app (served by the CDN on Vercel, by this handler elsewhere). A tiny handler
// instead of a plugin: fewer dependencies, and path traversal is explicitly refused.
const dist = path.join(config.root, 'public');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
app.setNotFoundHandler((req, reply) => {
  if (req.url.startsWith('/api/') || (req.method !== 'GET' && req.method !== 'HEAD')) return reply.code(404).send({ error: 'Route inconnue' });
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  let file = path.resolve(dist, rel);
  if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
  if (!fs.existsSync(file)) return reply.code(404).send('Interface non construite : lancez npm run build');
  const ext = path.extname(file);
  reply.type(TYPES[ext] ?? 'application/octet-stream');
  reply.header('Cache-Control', rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
  return reply.send(fs.readFileSync(file));
});


return app;
}

export function logStarted() {
  const users = get<{ n: number }>('SELECT COUNT(*) AS n FROM users')?.n ?? 0;
  console.log(`\n  Plateforme hospitalière (PoC) — http://${config.host}:${config.port}`);
  console.log(`  ${users} comptes de démonstration · IA : ${config.mistral.baseUrl} (${config.mistral.model})\n`);
}
