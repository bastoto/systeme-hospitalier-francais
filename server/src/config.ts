import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// On Vercel the only writable location is /tmp: the demo database lives there and is
// re-seeded whenever a new function instance starts (a public demo that resets itself).
export const onVercel = Boolean(process.env.VERCEL);
const dataDir = process.env.DATA_DIR ?? (onVercel ? '/tmp/shf-data' : path.join(root, 'data'));

export const config = {
  root,
  dataDir,
  dbFile: path.join(dataDir, 'hospital.db'),
  // Key encryption keys. In production these live in an HSM / KMS held by the hospital,
  // never next to the data. The file-based keyring is a stand-in for the PoC.
  keyringFile: process.env.KEYRING_FILE ?? path.join(dataDir, 'keys', 'keyring.json'),
  host: process.env.HOST ?? (onVercel ? '0.0.0.0' : '127.0.0.1'),
  port: Number(process.env.PORT ?? 3000),
  production: process.env.NODE_ENV === 'production',
  session: { idleMinutes: 15, maxHours: 10 },
  hospital: {
    name: process.env.HOSPITAL_NAME ?? 'Centre Hospitalier de Démonstration',
    finess: process.env.HOSPITAL_FINESS ?? '000000000',
    address: '1 rue de la Démonstration, 00000 Démoville',
    phone: '01 00 00 00 00',
  },
  // Mistral models are served inside the hospital (vLLM, Ollama, llama.cpp or Mistral's on-prem
  // offer) behind an OpenAI-compatible endpoint. No patient data is sent outside.
  mistral: {
    baseUrl: process.env.MISTRAL_BASE_URL ?? 'http://127.0.0.1:11434/v1',
    model: process.env.MISTRAL_MODEL ?? 'mistral',
    apiKey: process.env.MISTRAL_API_KEY ?? '',
    timeoutMs: Number(process.env.MISTRAL_TIMEOUT_MS ?? 120000),
  },
  // Voxtral (Mistral's speech model) served in the hospital, OpenAI-compatible /audio/transcriptions.
  voxtral: {
    baseUrl: process.env.VOXTRAL_BASE_URL ?? process.env.MISTRAL_BASE_URL ?? 'http://127.0.0.1:11434/v1',
    model: process.env.VOXTRAL_MODEL ?? 'voxtral-mini',
    timeoutMs: Number(process.env.VOXTRAL_TIMEOUT_MS ?? 60000),
  },
};
