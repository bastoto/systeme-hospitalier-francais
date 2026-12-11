import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolated data directory: tests never touch the demo database.
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'shf-test-'));

const { seal, open, rewrap, blindIndex, phoneticFr } = await import('../src/crypto/envelope.ts');
const { rotateKek } = await import('../src/crypto/keys.ts');
const { isValidNir, makeNir } = await import('../src/modules/nir.ts');
const { createPatient, findDuplicates, updatePatient, computeStatus } = await import('../src/modules/identity.ts');
const { audit, verifyChain } = await import('../src/audit.ts');
const { db } = await import('../src/db.ts');
const { checkSynthesis, pseudonymizer } = await import('../src/modules/ai.ts');
const { checkCoverage } = await import('../src/modules/coverage.ts');

test('envelope encryption round-trips and binds ciphertext to its row', () => {
  const c = seal('secret médical', 'patients|A|data');
  assert.equal(open(c, 'patients|A|data'), 'secret médical');
  assert.throws(() => open(c, 'patients|B|data'), 'a ciphertext moved to another row must not decrypt');
  const tampered = c.slice(0, -4) + (c.endsWith('AAAA') ? 'BBBB' : 'AAAA');
  assert.throws(() => open(tampered, 'patients|A|data'), 'tampering must be detected');
});

test('key rotation re-wraps data keys without re-encrypting data', () => {
  const c = seal('donnée', 'x|1|y');
  rotateKek();
  const r = rewrap(c, 'x|1|y');
  assert.notEqual(r.split('.')[1], c.split('.')[1]);
  assert.equal(r.split('.')[5], c.split('.')[5]);
  assert.equal(open(r, 'x|1|y'), 'donnée');
  assert.equal(open(c, 'x|1|y'), 'donnée', 'old key versions stay readable');
});

test('blind indexes ignore case and accents; phonetic key groups spelling variants', () => {
  assert.equal(blindIndex('family', 'Lefèvre'), blindIndex('family', 'LEFEVRE'));
  assert.equal(phoneticFr('PHILIPPE'), phoneticFr('FILIPE'));
});

test('NIR control key', () => {
  const nir = makeNir('F', '1984-03-12', '75', '111', '045');
  assert.ok(isValidNir(nir));
  assert.ok(!isValidNir(nir.slice(0, 13) + '00'));
  assert.ok(isValidNir(makeNir('M', '1960-01-01', '2A', '004', '001')));
});

test('RNIV status follows INS retrieval and ID document trust level', () => {
  const base = { birthName: 'X', givenNames: 'Y', sex: 'M' as const, birthDate: '2000-01-01', provenance: {} };
  assert.equal(computeStatus(base), 'provisoire');
  assert.equal(computeStatus({ ...base, idDocument: { type: 'livret_famille', checkedBy: 'a', checkedAt: '' } }), 'provisoire');
  assert.equal(computeStatus({ ...base, idDocument: { type: 'CNI', checkedBy: 'a', checkedAt: '' } }), 'validee');
  const ins = { matricule: makeNir('M', '2000-01-01', '75', '111', '001'), oid: 'o', retrievedAt: '' };
  assert.equal(computeStatus({ ...base, ins }), 'recuperee');
  assert.equal(computeStatus({ ...base, ins, idDocument: { type: 'passeport', checkedBy: 'a', checkedAt: '' } }), 'qualifiee');
});

test('duplicate detection finds variants of the same person, not homonyms born elsewhere in time', () => {
  createPatient({ birthName: 'NGUYEN', givenNames: 'Thi Lan', sex: 'F', birthDate: '1992-07-25' }, 't', 'test');
  createPatient({ birthName: 'DUPONT', givenNames: 'Marie', sex: 'F', birthDate: '1950-02-03' }, 't', 'test');
  const hits = findDuplicates({ birthName: 'Nguyen', givenNames: 'Lan', sex: 'F', birthDate: '1992-07-25', provenance: {} });
  assert.equal(hits.length, 1);
  const swapped = findDuplicates({ birthName: 'DUPONT', givenNames: 'Marie', sex: 'F', birthDate: '1950-03-02', provenance: {} });
  assert.equal(swapped.length, 1, 'day/month inversion is suspected');
  assert.equal(findDuplicates({ birthName: 'DUPONT', givenNames: 'Marie', sex: 'F', birthDate: '1987-11-30', provenance: {} }).length, 0);
});

test('INS traits cannot be edited by hand once retrieved from INSi', () => {
  const ins = { matricule: makeNir('M', '1970-05-05', '75', '111', '002'), oid: 'o', retrievedAt: '' };
  const p = createPatient({ birthName: 'MARTIN', givenNames: 'Paul', sex: 'M', birthDate: '1970-05-05', ins }, 't', 'insi');
  assert.throws(() => updatePatient(p.id, { birthName: 'MARTINS' }, 't', 'saisie'), /non modifiable/);
  assert.equal(updatePatient(p.id, { phone: '0600000000' }, 't', 'saisie').identity.phone, '0600000000');
});

test('audit chain detects modification and deletion', () => {
  for (let i = 0; i < 5; i++) audit({ actor: 'test', action: `action_${i}` });
  assert.ok(verifyChain().ok);
  const seq = (db.prepare('SELECT MAX(seq) AS s FROM audit_log').get() as { s: number }).s;
  db.prepare("UPDATE audit_log SET actor = 'intrus' WHERE seq = ?").run(seq - 2);
  assert.equal(verifyChain().ok, false);
  db.prepare("UPDATE audit_log SET actor = 'test' WHERE seq = ?").run(seq - 2);
  assert.ok(verifyChain().ok);
  db.prepare('DELETE FROM audit_log WHERE seq = ?').run(seq - 1);
  assert.equal(verifyChain().ok, false);
});

test('AI output checks flag invented sources, values and drugs', () => {
  const sources = [{ id: 'N1', label: 'note', text: 'Fièvre à 39 °C, traitée par ceftriaxone.' }];
  const items = [{ id: '1', patientId: 'p', encounterId: 'e', kind: 'allergie', data: { substance: 'Pénicillines' }, authorId: 'a', authorRole: 'r', createdAt: '', status: 'actif' }];
  const w = checkSynthesis({ paragraphs: [{ text: 'Fièvre à 40 °C sous amoxicilline. Aucune allergie connue.', sources: ['N1', 'N7'] }], followUp: [], vigilance: [] }, sources, items);
  assert.ok(w.some((x) => x.includes('N7')));
  assert.ok(w.some((x) => x.includes('« 40 »')));
  assert.ok(w.some((x) => x.includes('amoxicilline')));
  assert.ok(w.some((x) => x.includes('allergie')));
  const clean = checkSynthesis({ paragraphs: [{ text: 'Fièvre à 39 °C traitée par ceftriaxone.', sources: ['N1'] }], followUp: [], vigilance: [] }, sources, []);
  assert.deepEqual(clean, []);
});

test('pseudonymisation removes direct identifiers before prompting', () => {
  const p = createPatient({ birthName: 'LEBRUN', givenNames: 'Anne Sophie', sex: 'F', birthDate: '1980-04-02', phone: '06 11 22 33 44', gp: { name: 'Dr Jacques Vidal' } }, 't', 'test');
  const masked = pseudonymizer(p).mask('Mme Anne LEBRUN née le 02/04/1980, tél 06 11 22 33 44, adressée par Dr Jacques Vidal. NIR 2 80 04 75 111 003 12.');
  for (const leak of ['LEBRUN', 'Anne', '02/04/1980', '06 11', 'Vidal', '111 003']) assert.ok(!masked.includes(leak), `${leak} must be masked: ${masked}`);
});

test('coverage pre-check blocks expired rights and flags missing complementary insurance', () => {
  const p = createPatient({ birthName: 'TEST', givenNames: 'Cov', sex: 'M', birthDate: '1960-01-01' }, 't', 'test');
  const f = checkCoverage({ amo: { regime: 'RG', caisse: 'C', rightsUntil: '2020-01-01', ald: false, css: false, ame: false, source: 's', readAt: '' }, amc: null }, p);
  assert.ok(f.some((x) => x.code === 'AMO_EXPIREE' && x.level === 'bloquant'));
  assert.ok(f.some((x) => x.code === 'SANS_COMPLEMENTAIRE'));
  assert.ok(f.some((x) => x.code === 'INS_NON_QUALIFIEE'));
});

test('device events require a valid signature, a fresh timestamp and a unique nonce', async () => {
  const { pairRequest, confirmPairing, pairStatus, ingestDeviceEvent, signEvent } = await import('../src/modules/devices.ts');
  db.exec("INSERT OR IGNORE INTO units(code, name, kind) VALUES ('T', 'Test', 'hospitalisation')");
  db.exec("INSERT OR IGNORE INTO beds(id, unit, label, status, status_since) VALUES ('T-1', 'T', 'Lit test', 'libere', '2026-01-01')");
  const { code } = pairRequest('BTN-TEST01', 'bouton_lit');
  assert.throws(() => confirmPairing('BTN-TEST01', '000000' === code ? '111111' : '000000', 'T-1', 't'), /incorrect/);
  confirmPairing('BTN-TEST01', code, 'T-1', 't');
  const r = pairStatus('BTN-TEST01', code);
  assert.ok(r.paired);
  assert.throws(() => pairStatus('BTN-TEST01', code), 'the secret is delivered only once');
  const secret = (r as { secret: string }).secret;
  const body = JSON.stringify({ type: 'press' });
  const ts = String(Date.now());
  const nonce = crypto.randomBytes(8).toString('hex');
  const sig = signEvent(secret, 'BTN-TEST01', ts, nonce, body);
  assert.throws(() => ingestDeviceEvent({ serial: 'BTN-TEST01', ts, nonce, signature: sig }, JSON.stringify({ type: 'zone' })), /Signature/);
  assert.equal((ingestDeviceEvent({ serial: 'BTN-TEST01', ts, nonce, signature: sig }, body) as { action: string }).action, 'nettoyage');
  assert.throws(() => ingestDeviceEvent({ serial: 'BTN-TEST01', ts, nonce, signature: sig }, body), /Rejeu/);
  const old = String(Date.now() - 120_000);
  assert.throws(() => ingestDeviceEvent({ serial: 'BTN-TEST01', ts: old, nonce: 'n2', signature: signEvent(secret, 'BTN-TEST01', old, 'n2', body) }, body), /Horodatage/);
});

test('bed placement follows the care unit; the bed manager places anywhere; others request', async () => {
  const { canPlace, canRequest } = await import('../src/modules/beds.ts');
  const user = (role: string, unit: string | null) => ({ id: 'u', username: 'u', display_name: 'U', role, unit, rpps: null }) as never;
  const edDoctor = user('medecin', 'URG');
  assert.ok(canPlace(edDoctor, { unit: 'URG' }));
  assert.ok(canPlace(edDoctor, { unit: 'UHCD' }), 'the ED team runs the short-stay unit');
  assert.ok(!canPlace(edDoctor, { unit: 'CARDIO' }));
  assert.ok(canRequest(edDoctor, { unit: 'CARDIO' }));
  assert.ok(canPlace(user('infirmier', 'MED'), { unit: 'MED' }));
  assert.ok(!canPlace(user('infirmier', 'MED'), { unit: 'CHIR' }));
  assert.ok(canPlace(user('gestionnaire_lits', null), { unit: 'CARDIO' }));
  assert.ok(!canPlace(user('secretaire', null), { unit: 'MED' }) && !canRequest(user('secretaire', null), { unit: 'MED' }), 'no placement role, no request either');
});
