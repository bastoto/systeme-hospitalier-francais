// Entrypoint: `npm start` locally, detected automatically by Vercel (Fastify on Vercel Functions).
import Fastify from 'fastify';
import { start } from './server/src/main.ts';

await start(Fastify);
