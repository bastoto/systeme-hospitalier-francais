import crypto from 'node:crypto';
import { all, get, run } from '../db.ts';
import { open, seal } from '../crypto/envelope.ts';
import { ingestDeviceEvent, pairRequest, pairStatus, signEvent } from './devices.ts';

/**
 * Device simulator: behaves like the firmware of a bed button or BLE tag. Each simulated
 * device keeps its own secret (its "flash", stored sealed in the sim_devices table so every
 * server instance sees the same simulated fleet) and signs events exactly as hardware would,
 * so the server path exercised is the real one (signature, replay and pairing checks included).
 */
type SimRow = { serial: string; kind: string; code: string | null; secret_enc: string | null };
const aad = (serial: string) => `sim_devices|${serial}|secret`;

export function simList() {
  return all<SimRow>('SELECT * FROM sim_devices ORDER BY serial').map((d) => ({ serial: d.serial, kind: d.kind, code: d.secret_enc ? null : d.code, provisioned: Boolean(d.secret_enc) }));
}

/** Power on a new device in pairing mode: it shows a code on its screen / LED pattern. */
export function simPowerOn(kind: 'bouton_lit' | 'balise_ble') {
  const serial = `${kind === 'bouton_lit' ? 'BTN' : 'TAG'}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const { code } = pairRequest(serial, kind, 'sim-1.0');
  run('INSERT INTO sim_devices(serial, kind, code) VALUES (?,?,?)', serial, kind, code);
  return { serial, code };
}

/** The device polls until a bed manager has confirmed the pairing, then stores its secret. */
export function simCollectSecret(serial: string) {
  const d = get<SimRow>('SELECT * FROM sim_devices WHERE serial = ?', serial);
  if (!d?.code || d.secret_enc) throw new Error('Dispositif simulé inconnu ou déjà provisionné');
  const r = pairStatus(serial, d.code);
  if (r.paired) run('UPDATE sim_devices SET secret_enc = ?, code = NULL WHERE serial = ?', seal(r.secret, aad(serial)), serial);
  return { provisioned: r.paired };
}

function send(serial: string, event: Record<string, unknown>) {
  const d = get<SimRow>('SELECT * FROM sim_devices WHERE serial = ?', serial);
  if (!d?.secret_enc) throw new Error('Dispositif simulé non provisionné');
  const secret = open(d.secret_enc, aad(serial));
  const body = JSON.stringify(event);
  const ts = String(Date.now());
  const nonce = crypto.randomBytes(12).toString('hex');
  return ingestDeviceEvent({ serial, ts, nonce, signature: signEvent(secret, serial, ts, nonce, body) }, body);
}

export const simPress = (serial: string) => send(serial, { type: 'press', battery: 87 });
export const simZone = (serial: string, zone: string) => send(serial, { type: 'zone', zone, battery: 91 });

export function simForget(serial: string) {
  run('DELETE FROM sim_devices WHERE serial = ?', serial);
}
