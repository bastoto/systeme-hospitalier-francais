import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.ts';

/**
 * Keyring of key-encryption keys (KEKs). Each record is sealed with its own random data key
 * (envelope encryption); data keys are wrapped by the active KEK. Rotation adds a new KEK and
 * re-wraps data keys without touching the ciphertexts.
 *
 * Purpose-specific keys (blind indexes, audit chain, device secrets) are derived from the
 * active root with HKDF so that a leak of one cannot be used for another purpose.
 */
type Keyring = { active: string; keys: Record<string, string>; root: string };

let ring: Keyring | null = null;

function load(): Keyring {
  if (ring) return ring;
  // Several instances (serverless hosting) must share the same keys: provided by the host's
  // secret store as SHF_KEYRING. In production this would be an HSM / KMS held by the hospital.
  if (process.env.SHF_KEYRING) {
    ring = JSON.parse(process.env.SHF_KEYRING) as Keyring;
    return ring;
  }
  if (fs.existsSync(config.keyringFile)) {
    ring = JSON.parse(fs.readFileSync(config.keyringFile, 'utf8')) as Keyring;
    return ring;
  }
  fs.mkdirSync(path.dirname(config.keyringFile), { recursive: true });
  const kid = `k${Date.now().toString(36)}`;
  ring = {
    active: kid,
    keys: { [kid]: crypto.randomBytes(32).toString('base64') },
    root: crypto.randomBytes(32).toString('base64'),
  };
  fs.writeFileSync(config.keyringFile, JSON.stringify(ring, null, 2), { mode: 0o600 });
  return ring;
}

export function activeKek(): { kid: string; key: Buffer } {
  const r = load();
  return { kid: r.active, key: Buffer.from(r.keys[r.active], 'base64') };
}

export function kek(kid: string): Buffer {
  const k = load().keys[kid];
  if (!k) throw new Error(`Unknown key id ${kid}`);
  return Buffer.from(k, 'base64');
}

const derived = new Map<string, Buffer>();
export function purposeKey(purpose: 'blind-index' | 'audit-chain' | 'device-secret' | 'session'): Buffer {
  let k = derived.get(purpose);
  if (!k) {
    const root = Buffer.from(load().root, 'base64');
    k = Buffer.from(crypto.hkdfSync('sha256', root, Buffer.from('shf-poc'), Buffer.from(purpose), 32));
    derived.set(purpose, k);
  }
  return k;
}

export function rotateKek(): string {
  const r = load();
  const kid = `k${Date.now().toString(36)}`;
  r.keys[kid] = crypto.randomBytes(32).toString('base64');
  r.active = kid;
  fs.writeFileSync(config.keyringFile, JSON.stringify(r, null, 2), { mode: 0o600 });
  return kid;
}

export function keyringInfo() {
  const r = load();
  return { active: r.active, count: Object.keys(r.keys).length };
}
