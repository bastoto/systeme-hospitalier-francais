import crypto from 'node:crypto';
import { activeKek, kek, purposeKey } from './keys.ts';

/**
 * Field / record level envelope encryption with AES-256-GCM.
 * Format: v1.<kid>.<wrapIv>.<wrappedDek+tag>.<iv>.<ciphertext+tag>  (base64url parts)
 * The AAD binds a ciphertext to its table, row and column so ciphertexts cannot be swapped
 * between rows or fields without detection.
 */
const b64 = (b: Buffer) => b.toString('base64url');
const unb64 = (s: string) => Buffer.from(s, 'base64url');

function gcmEncrypt(key: Buffer, plain: Buffer, aad: string) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
  return { iv, ct };
}

function gcmDecrypt(key: Buffer, iv: Buffer, ctTag: Buffer, aad: string) {
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv);
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(ctTag.subarray(ctTag.length - 16));
  return Buffer.concat([d.update(ctTag.subarray(0, ctTag.length - 16)), d.final()]);
}

export function seal(plain: string, aad: string): string {
  const { kid, key } = activeKek();
  const dek = crypto.randomBytes(32);
  const w = gcmEncrypt(key, dek, `dek|${aad}`);
  const e = gcmEncrypt(dek, Buffer.from(plain, 'utf8'), aad);
  dek.fill(0);
  return ['v1', kid, b64(w.iv), b64(w.ct), b64(e.iv), b64(e.ct)].join('.');
}

export function open(sealed: string, aad: string): string {
  const [v, kid, wiv, wct, iv, ct] = sealed.split('.');
  if (v !== 'v1') throw new Error('Unsupported ciphertext version');
  const dek = gcmDecrypt(kek(kid), unb64(wiv), unb64(wct), `dek|${aad}`);
  const out = gcmDecrypt(dek, unb64(iv), unb64(ct), aad).toString('utf8');
  dek.fill(0);
  return out;
}

/** Re-wrap the data key under the active KEK (used for key rotation). */
export function rewrap(sealed: string, aad: string): string {
  const [, kid, wiv, wct, iv, ct] = sealed.split('.');
  const dek = gcmDecrypt(kek(kid), unb64(wiv), unb64(wct), `dek|${aad}`);
  const a = activeKek();
  const w = gcmEncrypt(a.key, dek, `dek|${aad}`);
  dek.fill(0);
  return ['v1', a.kid, b64(w.iv), b64(w.ct), iv, ct].join('.');
}

export const sealJson = (v: unknown, aad: string) => seal(JSON.stringify(v), aad);
export const openJson = <T>(s: string, aad: string): T => JSON.parse(open(s, aad)) as T;

/** Normalise French identity strings: uppercase, no accents, letters only. */
export function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/** Keyed blind index: lets us search encrypted fields by exact value without decrypting. */
export function blindIndex(kind: string, value: string): string {
  return crypto.createHmac('sha256', purposeKey('blind-index')).update(`${kind}:${normalize(value)}`).digest('hex').slice(0, 32);
}

/**
 * Simplified French phonetic key (Soundex adapted to French), used only to build blocking
 * candidates for duplicate detection; final scoring happens on decrypted values.
 */
export function phoneticFr(s: string): string {
  let w = normalize(s).replace(/[0-9]/g, '');
  if (!w) return '';
  w = w
    .replace(/^MAC/, 'MAK').replace(/PH/g, 'F').replace(/QU/g, 'K').replace(/GU([EI])/g, 'K$1')
    .replace(/C([EIY])/g, 'S$1').replace(/SCH/g, 'CH').replace(/EAU|AU/g, 'O').replace(/AI|EI/g, 'E')
    .replace(/OU/g, 'U').replace(/Y/g, 'I').replace(/W/g, 'V').replace(/H/g, '').replace(/([A-Z])\1+/g, '$1');
  const map: Record<string, string> = {
    B: '1', P: '1', C: '2', K: '2', Q: '2', D: '3', T: '3', L: '4', M: '5', N: '5', R: '6',
    G: '7', J: '7', X: '8', Z: '8', S: '8', F: '9', V: '9',
  };
  let code = w[0];
  let last = map[w[0]] ?? '';
  for (const ch of w.slice(1)) {
    const d = map[ch] ?? '';
    if (d && d !== last) code += d;
    last = d;
  }
  return (code + '000').slice(0, 4);
}

export function sha256(s: string | Buffer): string {
  return crypto.createHash('sha256').update(s).digest('hex');
}
