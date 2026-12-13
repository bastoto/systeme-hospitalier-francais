import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolated data directory seeded with the fictitious demo data.
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'shf-test-p1-'));

const { seed } = await import('../src/seed.ts');
const { all, get, run } = await import('../src/db.ts');
const psy = await import('../src/modules/psy.ts');
const { bjml, cellOpen, createBedRequest, refuseBedRequest, openBedRequests } = await import('../src/modules/bedrequests.ts');
const { forecastFor, markMedicallyFit, sweepDischarges } = await import('../src/modules/dischargeforecast.ts');
const { answerOpinion, requestOpinion } = await import('../src/modules/opinions.ts');
const { hasCareRelationship } = await import('../src/auth.ts');
const { trackingFor, sweepEd } = await import('../src/modules/edtracking.ts');

await seed();
type U = { id: string; username: string; display_name: string; role: string; unit: string | null };
const user = (u: string) => get<U>('SELECT id, username, display_name, role, unit FROM users WHERE username = ?', u)!;
const measure = (mode: string) => psy.listMeasures().find((m) => m.mode === mode)!;

test('psychiatry: only an in-house psychiatrist signs the 24 h certificate, and never twice', () => {
  const spi = measure('SPI');
  assert.throws(() => psy.signDocument(spi.id, 'certificat_24h', { text: 'Certificat circonstancié de test.' }, user('dr.urg')), /Signataire non habilité/);
  assert.throws(() => psy.signDocument(spi.id, 'certificat_24h', { text: 'Certificat circonstancié de test.' }, user('ide.psy')), /Signataire non habilité/);
  psy.signDocument(spi.id, 'certificat_24h', { text: 'Certificat circonstancié de test.' }, user('dr.psy'));
  assert.throws(() => psy.signDocument(spi.id, 'certificat_24h', { text: 'Une seconde version du certificat.' }, user('dr.psy2')), /déjà enregistrée/);
});

test('psychiatry: in imminent-peril admissions the 72 h certificate needs a different psychiatrist', () => {
  const spi = measure('SPI');
  assert.throws(() => psy.signDocument(spi.id, 'certificat_72h', { text: 'Même auteur que le certificat de 24 h.' }, user('dr.psy')), /autre médecin/);
  psy.signDocument(spi.id, 'certificat_72h', { text: 'Second psychiatre, forme de prise en charge.' }, user('dr.psy2'));
});

test('psychiatry: deadlines are computed from the admission time, late signatures stay flagged', () => {
  const sdre = measure('SDRE');
  assert.equal(sdre.items.find((i) => i.kind === 'certificat_72h')!.state, 'en_retard');
  psy.signDocument(sdre.id, 'certificat_72h', { text: 'Hospitalisation complète à poursuivre.' }, user('dr.psy'));
  assert.equal(psy.getMeasure(sdre.id)!.items.find((i) => i.kind === 'certificat_72h')!.state, 'fait_hors_delai');
  const sdt = measure('SDT');
  assert.equal(sdt.items.find((i) => i.kind === 'certificat_mensuel_1')!.state, 'a_venir', 'monthly certificate window not open yet');
});

test('psychiatry: an initial certificate older than 15 days is rejected', () => {
  const p = get<{ id: string }>("SELECT id FROM patients LIMIT 1")!;
  run("UPDATE psy_measures SET status = 'levee' WHERE patient_id = ?", p.id);
  const id = psy.createMeasure(p.id, 'SDT', null, { name: 'Tiers', relation: 'Frère' }, user('bureau.psy'));
  const old = new Date(Date.now() - 20 * 86_400_000).toISOString().slice(0, 10);
  assert.throws(() => psy.signDocument(id, 'certificat_initial_1', { text: 'Certificat extérieur ancien.', authorName: 'Dr Externe', documentDate: old }, user('bureau.psy')), /15 jours/);
});

test('isolation beyond 48 h raises an urgent task to inform the judge', () => {
  const r = psy.register()[0];
  run('UPDATE psy_restraints SET started_at = ? WHERE id = ?', new Date(Date.now() - 47 * 3_600_000).toISOString(), r.id);
  psy.renewRestraint(r.id, user('dr.psy'));
  assert.ok(get("SELECT 1 FROM tasks WHERE kind = 'psy_jld_info' AND ref = ? AND status = 'a_faire'", r.id));
  assert.equal(psy.register()[0].renewals, 1);
});

test('BJML is the 80th percentile of the same weekday over 8 weeks', () => {
  const day = new Date(Date.now() + 86_400_000);
  const values = all<{ day: string; ed_admissions: number }>("SELECT day, ed_admissions FROM flow_history WHERE unit = 'MED'")
    .filter((r) => new Date(r.day + 'T12:00:00').getDay() === day.getDay()).map((r) => r.ed_admissions).sort((a, b) => a - b);
  const b = bjml('MED', day);
  assert.equal(b.samples, values.length);
  assert.equal(b.value, values[Math.ceil(0.8 * values.length) - 1]);
});

test('bed-management cell hours follow Paris time, closed at weekends', () => {
  assert.equal(cellOpen(new Date('2026-12-14T10:00:00Z')), true, 'Monday 11:00 Paris');
  assert.equal(cellOpen(new Date('2026-12-14T21:00:00Z')), false, 'Monday 22:00 Paris');
  assert.equal(cellOpen(new Date('2026-12-12T10:00:00Z')), false, 'Saturday');
});

test('a refused bed request stays open and the refusal is logged with its reason', () => {
  const r = openBedRequests().find((x) => x.unit === 'CARDIO')!;
  refuseBedRequest(r.id, 'pas_de_lit', 'dr.cardio', 'CARDIO');
  const after = openBedRequests().find((x) => x.id === r.id)!;
  assert.equal(after.status, 'en_attente');
  assert.ok(after.refusals.some((x) => x.unit === 'CARDIO'));
  assert.throws(() => refuseBedRequest(r.id, 'parce_que', 'dr.cardio', 'CARDIO'), /Motif/);
  assert.throws(() => createBedRequest(r.encounterId, { destination: 'inconnue' }, user('dr.urg')), /destination/);
});

test('a medically fit patient without a delay reason raises a task for the unit', () => {
  const e = get<{ id: string }>("SELECT id FROM encounters WHERE unit = 'CARDIO' AND status != 'sorti' ORDER BY arrival_at LIMIT 1")!;
  markMedicallyFit(e.id, 'dr.cardio');
  run('UPDATE discharge_forecasts SET fit_at = ?, delay_reason = NULL WHERE encounter_id = ?', new Date(Date.now() - 30 * 3_600_000).toISOString(), e.id);
  assert.equal(forecastFor(e.id)!.needsReason, true);
  sweepDischarges();
  assert.ok(get("SELECT 1 FROM tasks WHERE kind = 'sortie_retard' AND ref = ? AND status = 'a_faire' AND unit = 'CARDIO'", e.id));
});

test('an opinion request opens the record to the consulted unit, only that unit answers', () => {
  const e = get<{ id: string; patient_id: string }>("SELECT id, patient_id FROM encounters WHERE unit = 'MED' AND status != 'sorti' LIMIT 1")!;
  const cardio = user('dr.cardio');
  assert.equal(hasCareRelationship(cardio as never, e.patient_id), false);
  const id = requestOpinion(e.id, 'CARDIO', 'urgent', 'Souffle systolique nouveau, avis sur échographie.', user('dr.med'));
  assert.equal(hasCareRelationship(cardio as never, e.patient_id), true);
  assert.throws(() => answerOpinion(id, 'Réponse par une autre unité.', user('dr.urg')));
  answerOpinion(id, 'Échographie cardiaque demain matin, pas de contre-indication à la sortie.', cardio);
  assert.equal(get<{ status: string }>('SELECT status FROM opinion_requests WHERE id = ?', id)!.status, 'repondu');
});

test('ED: every triaged patient has a named doctor, and a late first contact escalates', () => {
  const e = get<{ id: string }>("SELECT e.id FROM encounters e JOIN ed_tracking t ON t.encounter_id = e.id WHERE t.first_medical_at IS NULL LIMIT 1")!;
  assert.ok(trackingFor(e.id)!.doctor);
  run('UPDATE ed_tracking SET last_reeval_at = ? WHERE encounter_id = ?', new Date(Date.now() - 3 * 3_600_000).toISOString(), e.id);
  sweepEd();
  assert.ok(get("SELECT 1 FROM tasks WHERE kind = 'ed_reevaluation' AND ref LIKE ? AND status = 'a_faire'", `${e.id}:%`));
});
