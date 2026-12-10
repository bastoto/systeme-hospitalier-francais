import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { open, seal } from '../crypto/envelope.ts';
import { getBed, handleBedButton, updateZone } from './beds.ts';
import { audit } from '../audit.ts';

/**
 * Connected-bed fleet ("flotte de lits connectés"). Hardware is out of scope for the PoC;
 * this is the server side a future bed button or BLE tag would talk to.
 *
 * Pairing: the device announces itself and shows a 6-digit code; a bed manager types the
 * code and chooses the bed. The device then fetches its own secret once.
 * Events: every message is signed with HMAC-SHA256 over serial, timestamp, nonce and body;
 * stale timestamps (> 60 s) and replayed nonces are rejected.
 */
const aad = (serial: string) => `devices|${serial}|secret`;
const codeHash = (serial: string, code: string) => crypto.createHash('sha256').update(`${serial}:${code}`).digest('hex');

export function pairRequest(serial: string, kind: string, firmware?: string) {
  if (!/^[A-Z0-9-]{6,32}$/.test(serial)) throw new Error('Numéro de série invalide');
  if (!['bouton_lit', 'balise_ble'].includes(kind)) throw new Error('Type de dispositif inconnu');
  const existing = get<{ status: string }>('SELECT status FROM devices WHERE serial = ?', serial);
  if (existing?.status === 'appaire') throw new Error('Dispositif déjà appairé : le retirer de la flotte avant de le ré-appairer');
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  if (existing) {
    run("UPDATE devices SET status = 'en_attente', kind = ?, pairing_code_hash = ?, firmware = ?, bed_id = NULL, secret_enc = NULL WHERE serial = ?", kind, codeHash(serial, code), firmware ?? null, serial);
  } else {
    run("INSERT INTO devices(id, serial, kind, status, pairing_code_hash, firmware, created_at) VALUES (?,?,?,'en_attente',?,?,?)", crypto.randomUUID(), serial, kind, codeHash(serial, code), firmware ?? null, now());
  }
  return { code };
}

export function confirmPairing(serial: string, code: string, bedId: string, actor: string) {
  const d = get<{ status: string; pairing_code_hash: string | null; kind: string }>('SELECT status, pairing_code_hash, kind FROM devices WHERE serial = ?', serial);
  if (!d || d.status !== 'en_attente' || !d.pairing_code_hash) throw new Error('Aucune demande d\'appairage en attente pour ce dispositif');
  const ok = crypto.timingSafeEqual(Buffer.from(d.pairing_code_hash), Buffer.from(codeHash(serial, code)));
  if (!ok) throw new Error('Code d\'appairage incorrect');
  if (!getBed(bedId)) throw new Error('Lit introuvable');
  if (d.kind === 'bouton_lit' && get("SELECT 1 FROM devices WHERE bed_id = ? AND kind = 'bouton_lit' AND status = 'appaire'", bedId)) throw new Error('Ce lit a déjà un bouton appairé');
  const secret = crypto.randomBytes(32).toString('base64url');
  // The pairing code stays valid until the device collects its secret (pairStatus).
  run("UPDATE devices SET status = 'appaire', bed_id = ?, secret_enc = ?, last_seen = ? WHERE serial = ?", bedId, seal(secret, aad(serial)), now(), serial);
  audit({ actor, action: 'appairage_dispositif', resource: 'device', resourceId: serial, detail: `lit ${bedId}` });
}

/** Called by the device with its displayed code: returns the secret exactly once. */
export function pairStatus(serial: string, code: string) {
  const d = get<{ status: string; pairing_code_hash: string | null; secret_enc: string | null }>('SELECT status, pairing_code_hash, secret_enc FROM devices WHERE serial = ?', serial);
  if (!d || !d.pairing_code_hash || d.pairing_code_hash !== codeHash(serial, code)) throw new Error('Inconnu');
  if (d.status !== 'appaire' || !d.secret_enc) return { paired: false as const };
  run('UPDATE devices SET pairing_code_hash = NULL WHERE serial = ?', serial);
  return { paired: true as const, secret: open(d.secret_enc, aad(serial)) };
}

export function unpair(serial: string, actor: string) {
  run("UPDATE devices SET status = 'retire', bed_id = NULL, secret_enc = NULL, pairing_code_hash = NULL WHERE serial = ?", serial);
  audit({ actor, action: 'retrait_dispositif', resource: 'device', resourceId: serial });
}

export function signEvent(secret: string, serial: string, ts: string, nonce: string, body: string) {
  return crypto.createHmac('sha256', secret).update(`${serial}.${ts}.${nonce}.${body}`).digest('hex');
}

/** Verify and apply a signed device event. Used by the HTTP route and by the simulator alike. */
export function ingestDeviceEvent(h: { serial?: string; ts?: string; nonce?: string; signature?: string }, body: string) {
  const { serial, ts, nonce, signature } = h;
  if (!serial || !ts || !nonce || !signature) throw new Error('En-têtes de signature manquants');
  const d = get<{ status: string; secret_enc: string | null; bed_id: string | null; kind: string }>('SELECT status, secret_enc, bed_id, kind FROM devices WHERE serial = ?', serial);
  if (!d || d.status !== 'appaire' || !d.secret_enc || !d.bed_id) throw new Error('Dispositif non appairé');
  if (Math.abs(Date.now() - Number(ts)) > 60_000) throw new Error('Horodatage hors fenêtre');
  const expected = signEvent(open(d.secret_enc, aad(serial)), serial, ts, nonce, body);
  if (!/^[0-9a-f]{64}$/.test(signature) || !crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'))) {
    audit({ actor: `dispositif:${serial}`, action: 'signature_invalide', outcome: 'refuse', resource: 'device', resourceId: serial });
    throw new Error('Signature invalide');
  }
  run('DELETE FROM device_nonces WHERE at < ?', Date.now() - 120_000);
  if (get('SELECT 1 FROM device_nonces WHERE nonce = ?', `${serial}:${nonce}`)) throw new Error('Rejeu détecté');
  run('INSERT INTO device_nonces(nonce, at) VALUES (?,?)', `${serial}:${nonce}`, Date.now());

  const evt = JSON.parse(body) as { type: 'press' | 'zone' | 'heartbeat'; zone?: string; battery?: number };
  run('UPDATE devices SET last_seen = ?, battery = COALESCE(?, battery) WHERE serial = ?', now(), evt.battery ?? null, serial);
  if (evt.type === 'press' && d.kind === 'bouton_lit') return handleBedButton(d.bed_id, serial);
  if (evt.type === 'zone' && evt.zone) { updateZone(d.bed_id, evt.zone); return { action: 'zone', zone: evt.zone }; }
  return { action: 'heartbeat' };
}

export function listDevices() {
  return all('SELECT id, serial, kind, status, bed_id, firmware, battery, last_seen, created_at FROM devices ORDER BY status, serial');
}
