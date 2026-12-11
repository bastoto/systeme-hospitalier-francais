// Entrypoint: `npm start` locally, detected automatically by Vercel (Fastify on Vercel Functions).
import Fastify from 'fastify';
import { buildApp, logStarted } from './server/src/main.ts';
import { config } from './server/src/config.ts';

const app = buildApp(Fastify);

app.listen({ host: config.host, port: config.port }, (err) => {
  if (err) {
    console.error(err);
    process.exit(1);
  }
  logStarted();
});
