import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.ts';
import { ingestDeviceEvent, pairRequest, pairStatus, signEvent } from './devices.ts';

/**
 * Device simulator: behaves like the firmware of a bed button or BLE tag. It keeps its
 * secret in its own "flash" (a local file) and signs events exactly as hardware would, so the
 * server path exercised is the real one (signature, replay and pairing checks included).
 */
type SimDevice = { serial: string; kind: string; code?: string; secret?: string };
const file = path.join(config.dataDir, 'simulated-devices.json');

function load(): Record<string, SimDevice> {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
}
function save(d: Record<string, SimDevice>) {
  fs.writeFileSync(file, JSON.stringify(d, null, 2), { mode: 0o600 });
}

export function simList() {
  return Object.values(load()).map((d) => ({ serial: d.serial, kind: d.kind, code: d.secret ? null : d.code ?? null, provisioned: Boolean(d.secret) }));
}

/** Power on a new device in pairing mode: it shows a code on its screen / LED pattern. */
export function simPowerOn(kind: 'bouton_lit' | 'balise_ble') {
  const all = load();
  const serial = `${kind === 'bouton_lit' ? 'BTN' : 'TAG'}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const { code } = pairRequest(serial, kind, 'sim-1.0');
  all[serial] = { serial, kind, code };
  save(all);
  return { serial, code };
}

/** The device polls until a bed manager has confirmed the pairing, then stores its secret. */
export function simCollectSecret(serial: string) {
  const all = load();
  const d = all[serial];
  if (!d?.code) throw new Error('Dispositif simulé inconnu ou déjà provisionné');
  const r = pairStatus(serial, d.code);
  if (r.paired) { d.secret = r.secret; delete d.code; save(all); }
  return { provisioned: r.paired };
}

function send(serial: string, event: Record<string, unknown>) {
  const d = load()[serial];
  if (!d?.secret) throw new Error('Dispositif simulé non provisionné');
  const body = JSON.stringify(event);
  const ts = String(Date.now());
  const nonce = crypto.randomBytes(12).toString('hex');
  return ingestDeviceEvent({ serial, ts, nonce, signature: signEvent(d.secret, serial, ts, nonce, body) }, body);
}

export const simPress = (serial: string) => send(serial, { type: 'press', battery: 87 });
export const simZone = (serial: string, zone: string) => send(serial, { type: 'zone', zone, battery: 91 });

export function simForget(serial: string) {
  const all = load();
  delete all[serial];
  save(all);
}
