import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'shf-test-p2-'));

const { seed } = await import('../src/seed.ts');
const { all, get, run } = await import('../src/db.ts');
const ori = await import('../src/modules/orientation.ts');
const tr = await import('../src/modules/transport.ts');
const th = await import('../src/modules/theatre.ts');
const rpu = await import('../src/modules/rpu.ts');
const cod = await import('../src/modules/coding.ts');
const ind = await import('../src/modules/indicators.ts');
const { forecastFor, markMedicallyFit } = await import('../src/modules/dischargeforecast.ts');
const { getEncounter } = await import('../src/modules/encounters.ts');
const { parisDay, addDays } = await import('../src/modules/time.ts');

await seed();
type U = { id: string; username: string; display_name: string; role: string; unit: string | null; rpps: string | null };
const user = (u: string) => get<U>('SELECT id, username, display_name, role, unit, rpps FROM users WHERE username = ?', u)!;
const stayOf = (reason: string) => all<{ id: string; patient_id: string }>("SELECT id, patient_id FROM encounters WHERE status != 'sorti'").find((e) => getEncounter(e.id)!.data.reason.startsWith(reason))!;

test('orientation: both parts signed before sending, parallel requests capped, confirmation withdraws the others', () => {
  const e = stayOf('Chute à domicile');
  const id = ori.createOrientation(e.id, 'ehpad', user('social'));
  assert.throws(() => ori.sendOrientation(id, [ori.DIRECTORY.ehpad[0]], user('dr.med')), /deux volets/);
  assert.throws(() => ori.signPart(id, 'medical', user('dr.med')), /autonomie/);
  ori.updatePart(id, 'medical', { autonomy: 'GIR 3', careNeeds: 'Aide aux actes essentiels' }, user('dr.med'));
  ori.signPart(id, 'medical', user('dr.med'));
  assert.throws(() => ori.signPart(id, 'social', user('social')), /mode de vie/);
  ori.updatePart(id, 'social', { living: 'Seul à domicile', consent: true }, user('social'));
  ori.signPart(id, 'social', user('social'));
  assert.throws(() => ori.sendOrientation(id, ori.DIRECTORY.ehpad.slice(0, 6), user('dr.med')), /Au plus 5/);
  assert.equal(ori.sendOrientation(id, ori.DIRECTORY.ehpad.slice(0, 3), user('dr.med')), 3);
  const targets = all<{ id: string; establishment: string }>('SELECT id, establishment FROM orientation_targets WHERE request_id = ?', id);
  ori.answerTarget(targets[0].id, 'accord', { proposedDate: addDays(parisDay(), 5) }, 'test');
  ori.confirmAdmission(targets[0].id, user('dr.med'));
  const after = all<{ status: string }>('SELECT status FROM orientation_targets WHERE request_id = ? ORDER BY establishment', id).map((t) => t.status).sort();
  assert.deepEqual(after, ['confirmee', 'retiree', 'retiree']);
  assert.equal(forecastFor(e.id)!.forecastDate, addDays(parisDay(), 5));
});

test('orientation: the medical part is pre-filled from the record', () => {
  const e = stayOf('Pneumopathie');
  const o = ori.orientationsFor(e.id)[0];
  assert.ok(o.medical.diagnoses.length >= 1 && o.medical.allergies.some((a) => a.includes('Pénicillines')));
});

test('home checklist: a pending item gives a medically fit patient the "home help" delay reason', () => {
  const e = stayOf('Pyélonéphrite');
  markMedicallyFit(e.id, user('dr.med').id);
  ori.updateChecklistItem(e.id, 'ssiad', { status: 'demande' }, user('ide.med') as never);
  assert.equal(forecastFor(e.id)!.delayReason, 'domicile');
});

test('transport: the RPPS comes from the prescriber identity; carriers are allocated in turn; timestamps are kept', () => {
  const e = stayOf('Pyélonéphrite');
  assert.throws(() => tr.prescribeTransport(e.id, { mode: 'vsl' }, { ...user('dr.med'), rpps: null }), /RPPS/);
  const id = tr.prescribeTransport(e.id, { mode: 'taxi_conventionne' }, user('dr.med'));
  const c1 = tr.orderTransport(id, user('secr.chir'));
  tr.cancelTransport(id, 'test', user('secr.chir'));
  const id2 = tr.prescribeTransport(e.id, { mode: 'taxi_conventionne' }, user('dr.med'));
  const c2 = tr.orderTransport(id2, user('secr.chir'));
  assert.notEqual(c1, c2, 'neutral allocation alternates between eligible carriers');
  tr.acceptTransport(id2, new Date(Date.now() + 30 * 60000).toISOString());
  tr.markReady(id2);
  tr.markPickedUp(id2);
  const v = tr.transportsFor(e.id).find((t) => t.id === id2)!;
  assert.ok(v.prescribedAt && v.orderedAt && v.acceptedAt && v.readyAt && v.pickupAt);
  assert.equal(v.rpps, user('dr.med').rpps);
});

test('theatre: a request on hold cannot be programmed', () => {
  const held = all<{ id: string }>("SELECT id FROM theatre_cases WHERE on_hold = 1")[0];
  assert.throws(() => th.programCase(held.id, { room: 'Salle 3', day: addDays(parisDay(), 9), start: '08:00' }, user('secr.chir')), /attente/);
});

test('theatre: reprogramming clones the programming and re-triggers material, anaesthesia and reminders', () => {
  const c = get<{ id: string }>("SELECT id FROM theatre_cases WHERE status = 'programmee' AND room = 'Salle 1' AND planned_day = ?", addDays(parisDay(), 4))!;
  const before = th.getCase(c.id)!;
  run("UPDATE tasks SET status = 'fait' WHERE kind IN ('bloc_materiel','bloc_anesthesie')");
  const r = th.reprogramCase(c.id, { room: 'Salle 2', day: addDays(parisDay(), 11), start: '09:00', reason: 'materiel' }, user('secr.chir'));
  const after = th.getCase(r.id)!;
  assert.equal(th.getCase(c.id)!.status, 'reprogrammee');
  assert.equal(after.clonedFrom, c.id);
  assert.equal(after.procedure, before.procedure);
  assert.equal(after.side, before.side);
  assert.equal(after.anaesthValidated, null, 'anaesthesia must be re-validated');
  assert.ok(get("SELECT 1 FROM tasks WHERE kind = 'bloc_materiel' AND ref = ? AND status = 'a_faire'", r.id), 'material re-ordered');
  assert.ok(get("SELECT 1 FROM tasks WHERE kind = 'bloc_anesthesie' AND ref = ? AND status = 'a_faire'", r.id));
  assert.equal(after.messages.filter((m) => m.status === 'planifie').length, 2, 'new D-3 and D-1 reminders');
  assert.ok(after.messages.some((m) => m.text.includes('Apixaban')), 'anticoagulant instruction carried to the new date');
  assert.throws(() => th.programCase(r.id, { room: 'Salle 2', day: addDays(parisDay(), 11), start: '09:00' }, user('secr.chir')));
});

test('theatre: a cancellation not reprogrammed within 48 h raises a task', () => {
  th.sweepTheatre();
  assert.ok(get("SELECT 1 FROM tasks WHERE kind = 'bloc_reprogrammer' AND status = 'a_faire'"));
});

test('theatre indicators are computed from the room timestamps', () => {
  const i = th.theatreIndicators();
  assert.ok(i.sessions > 20 && i.operations > 50);
  assert.ok(i.occupancyRate! > 0 && i.occupancyRate! <= 100);
});

test('RPU: derived fields, blocking checks, CCMU coherence and FPU', () => {
  const e = stayOf('Douleur lombaire');
  let r = rpu.rpuFor(e.id)!;
  assert.equal(r.coded.motif, 'N23');
  assert.ok(r.checks.some((c) => c.level === 'bloquant' && c.message.includes('CCMU')));
  rpu.saveRpu(e.id, { ccmu: '2' }, user('dr.urg'));
  r = rpu.rpuFor(e.id)!;
  assert.equal(r.derived.transport, 'PERSO');
  assert.ok(!r.checks.some((c) => c.level === 'bloquant'), 'complete while the visit is ongoing (no exit yet)');
  assert.throws(() => rpu.validateRpu(e.id, user('dim')), /non terminé/);
  assert.throws(() => rpu.saveRpu(e.id, { motif: 'XXX' }, user('dr.urg')), /thésaurus/);
  const chest = stayOf('Douleur thoracique');
  rpu.saveRpu(chest.id, { motif: 'R07.4', ccmu: '1' }, user('dr.urg'));
  assert.ok(rpu.rpuFor(chest.id)!.checks.some((c) => c.message.includes('FRENCH 2')));
  assert.equal(rpu.suggestMotif('Traumatisme de la cheville droite (football)'), 'S93.4');
});

test('coding: blocked without the operative report; every code must cite evidence', () => {
  const list = cod.codingWorklist();
  const blocked = list.find((x) => x.status === 'incomplet' && x.missing.some((m) => m.includes('opératoire')))!;
  assert.ok(blocked);
  assert.throws(() => cod.codeStay(blocked.encounterId, { dp: { code: 'M16.1', label: 'Coxarthrose', sources: ['x'] } }, user('dim')));
  const ready = list.find((x) => x.status === 'pret')!;
  const ev = cod.evidenceFor(ready.encounterId);
  assert.throws(() => cod.codeStay(ready.encounterId, { dp: { code: 'J18.9', label: 'Pneumopathie', sources: [] } }, user('dim')), /preuve/);
  cod.codeStay(ready.encounterId, { dp: { code: 'J18.9', label: 'Pneumopathie', sources: [ev[0].id] } }, user('dim'));
  assert.equal(cod.readinessFor(ready.encounterId)!.status, 'code');
});

test('indicator factory: letter criteria, flow and billing computed without manual audit; report sealed', () => {
  const i = ind.computeIndicators(30);
  assert.equal(i.lettres.stays, 7);
  assert.ok(i.lettres.sameDayRate! > 0 && i.lettres.sameDayRate! < 100);
  assert.ok(i.flux.decisionToBedMedianMin! > 0);
  assert.ok(i.facturation.rejectionRate !== null);
  const id = ind.signReport(user('qualite'));
  assert.equal(ind.getReport(id)!.integrity, true);
  run("UPDATE indicator_reports SET data = replace(data, '\"stays\":7', '\"stays\":8') WHERE id = ?", id);
  assert.equal(ind.getReport(id)!.integrity, false, 'tampering is detected');
});
