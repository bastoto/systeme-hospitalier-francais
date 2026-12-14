import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'shf-test-p3-'));
process.env.MISTRAL_BASE_URL = 'http://127.0.0.1:9'; // no model: deterministic fallbacks
process.env.VOXTRAL_BASE_URL = 'http://127.0.0.1:9';

const { seed } = await import('../src/seed.ts');
const { all, get, run } = await import('../src/db.ts');
const img = await import('../src/modules/imaging.ts');
const tf = await import('../src/modules/transfusion.ts');
const rec = await import('../src/modules/reconciliation.ts');
const ros = await import('../src/modules/roster.ts');
const rcp = await import('../src/modules/rcp.ts');
const bir = await import('../src/modules/birth.ts');
const eig = await import('../src/modules/eigs.ts');
const dic = await import('../src/modules/dictation.ts');
const { getEncounter, listClinical, addClinical } = await import('../src/modules/encounters.ts');
const { parisDay, addDays } = await import('../src/modules/time.ts');

await seed();
type U = { id: string; username: string; display_name: string; role: string; unit: string | null; rpps: string | null };
const user = (u: string) => get<U>('SELECT id, username, display_name, role, unit, rpps FROM users WHERE username = ?', u)!;
const stayOf = (reason: string) => all<{ id: string; patient_id: string }>("SELECT id, patient_id FROM encounters WHERE status != 'sorti'").find((e) => getEncounter(e.id)!.data.reason.startsWith(reason))!;

test('imaging: context is read from the record, the radiologist decides, the report returns to the record', () => {
  const chest = stayOf('Douleur thoracique');
  const r = img.imagingFor(chest.id)[0];
  assert.ok(r.warnings.some((w) => w.includes('Créatinine')), 'missing creatinine flagged for an injected CT');
  assert.throws(() => img.requestImaging(chest.id, { situation: 'aorte', modality: 'IRM', urgency: 'urgente', question: 'Question suffisamment longue' }, user('dr.urg')), /Modalité/);
  const lombaire = stayOf('Douleur lombaire');
  assert.throws(() => img.requestImaging(lombaire.id, { situation: 'colique', modality: 'TDM', urgency: 'jour', question: 'Calcul urétéral, dilatation ?' }, user('dr.urg')), /grossesse/);
  assert.throws(() => img.decideImaging(r.id, { accept: false }, user('dr.radio')), /Motif/);
  img.decideImaging(r.id, { accept: true, protocol: 'Angio-TDM aortique', telerad: true }, user('dr.radio'));
  assert.ok(get("SELECT 1 FROM outbox WHERE channel = 'teleradiologie' AND ref = ?", r.id), 'teleradiology request generated once from the same object');
  img.reportImaging(r.id, { report: 'Pas de dissection.', conclusion: 'Absence de dissection aortique.' }, user('dr.radio'));
  assert.ok(listClinical(chest.patient_id, chest.id).some((i) => i.kind === 'resultat' && String(i.data.value).includes('dissection')));
});

test('blood products: no order without full immunohaematology outside vital emergency; bedside checks are mandatory', () => {
  const chest = stayOf('Douleur thoracique');
  assert.throws(() => tf.orderBlood(chest.id, { products: [{ type: 'CGR', qty: 1 }], indication: 'Anémie', urgency: 'P' }, user('dr.urg')), /deux déterminations/);
  const r = tf.orderBlood(chest.id, { products: [{ type: 'CGR', qty: 2 }], indication: 'Hémorragie active', urgency: 'UVI' }, user('dr.urg'));
  assert.ok(r.warnings.length >= 1);
  const ic = stayOf('Insuffisance cardiaque');
  const o = tf.ordersFor(ic.id)[0];
  assert.equal(o.status, 'delivree');
  tf.receive(o.id, user('ide.cardio'));
  assert.throws(() => tf.bedside(o.id, { identite: true, produit: true }, user('ide.cardio')), /interdite/);
  assert.ok(get("SELECT 1 FROM tasks WHERE kind = 'transfusion_controle' AND ref = ?", o.id));
  tf.bedside(o.id, { identite: true, produit: true, compatibilite: true }, user('ide.cardio'));
  tf.trace(o.id, user('ide.cardio'));
  assert.equal(tf.ordersFor(ic.id)[0].status, 'tracee');
});

test('reconciliation: discrepancies need a documented decision; unintentional ones block validation until corrected', () => {
  const e = stayOf('Chute à domicile');
  const r = rec.reconciliationsFor(e.id)[0];
  assert.deepEqual(r.discrepancies.map((d) => d.kind).sort(), ['ajout', 'modification', 'omission', 'omission', 'omission']);
  assert.throws(() => rec.validateReconciliation(r.id, user('pharma')), /non statuée/);
  const key = (k: string) => r.discrepancies.find((d) => d.key.includes(k))!.key;
  assert.throws(() => rec.decide(r.id, key('zolpidem'), 'intentionnelle', '', user('dr.med')), /documentée/);
  rec.decide(r.id, key('zolpidem'), 'intentionnelle', 'Arrêt : risque de chute', user('dr.med'));
  rec.decide(r.id, key('furosemide'), 'intentionnelle', 'Arrêté par le cardiologue en 2025 (DMP non à jour)', user('dr.med'));
  rec.decide(r.id, key('paracetamol'), 'intentionnelle', 'Systématique pendant le séjour', user('dr.med'));
  rec.decide(r.id, key('enoxaparine'), 'intentionnelle', 'Remplace l\'apixaban pendant le séjour', user('dr.med'));
  rec.decide(r.id, key('apixaban'), 'non_intentionnelle', '', user('dr.med'));
  assert.throws(() => rec.validateReconciliation(r.id, user('pharma')), /non intentionnelle/);
  addClinical(e.patient_id, e.id, 'traitement', { name: 'Apixaban 2,5 mg', dose: '1 cp matin et soir', context: 'sejour' }, { id: user('dr.med').id, role: 'Médecin' });
  rec.updateBmo(r.id, { confirm: ['amlodipine', 'apixaban', 'zolpidem', 'paracetamol', 'furosemide'] }, user('pharma'));
  rec.validateReconciliation(r.id, user('pharma'));
  assert.equal(rec.reconciliationsFor(e.id)[0].status, 'validee');
});

test('roster: rest rules detected; replacement cascade proposes only compliant staff; first acceptance fills', () => {
  const r = ros.roster('MED', parisDay(), 14);
  assert.ok(r.staff.find((s) => s.name === 'Céline Marchetti')!.violations.some((v) => v.includes('repos de 9.5 h')));
  const req = r.requests[0];
  assert.equal(req.step, 'pool');
  assert.throws(() => ros.respond(req.id, 'not-a-candidate', 'accepte'), /sollicitée/);
  const c = req.history[0].candidates;
  ros.respond(req.id, c[0].id, 'refuse');
  ros.respond(req.id, c[1].id, 'accepte');
  const after = ros.roster('MED', parisDay(), 14).requests[0];
  assert.equal(after.status, 'pourvue');
  assert.equal(get<{ code: string }>('SELECT code FROM shifts WHERE staff_id = ? AND day = ?', c[1].id, req.day)!.code, 'J');
  assert.ok(ros.violations(c[1].id, req.day).length === 0);
  const doc = ros.medicalTime('MED', parisDay()).find((d) => d.name === 'Dr Karim Haddad')!;
  assert.ok(doc.halfDays >= 10);
});

test('RCP: incomplete files are not registered; one decision produces report, PPS and GP letter', () => {
  const f = rcp.listRcp()[0];
  assert.throws(() => rcp.registerRcp(f.id, user('dr.med')), /incomplète/);
  assert.ok(f.data.histology.includes('Adénocarcinome'), 'histology pre-filled from the record');
  rcp.updateRcp(f.id, { icd10: 'C18.7', tnm: 'cT3 N0 M0', performance: '0', question: 'Indication de colectomie sigmoïdienne d\'emblée ?' });
  rcp.registerRcp(f.id, user('secretariat'));
  assert.throws(() => rcp.decideRcp(f.id, { proposal: 'Colectomie sigmoïdienne', type: 'standard', nextStep: 'Consultation chirurgicale', participants: 'Gastro-entérologue, chirurgien' }, user('dr.med')), /trois/);
  const out = rcp.decideRcp(f.id, { proposal: 'Colectomie sigmoïdienne par cœlioscopie, curage ganglionnaire', type: 'standard', nextStep: 'Consultation chirurgicale sous 15 jours', participants: 'gastro-entérologue, chirurgien digestif, oncologue, radiologue' }, user('dr.med'));
  assert.ok(out.report && out.pps);
  assert.ok(get("SELECT 1 FROM outbox WHERE channel = 'mssante' AND ref = ?", out.report));
  assert.equal(get<{ n: number }>("SELECT COUNT(*) AS n FROM outbox WHERE channel = 'dcc'")!.n, 2);
});

test('births: one entry produces the child identity, certificates and deadlines; screening not before 48 h', () => {
  const mother = bir.mothersInWard().find((m) => m.births === 0)!;
  assert.throws(() => bir.declareBirth(mother.encounterId, { bornAt: new Date().toISOString(), sex: 'M', weightG: 3500, termWeeks: 40, termDays: 1, delivery: 'voie_basse', apgar1: 9, apgar5: 10, childBirthName: '', childGivenNames: '', rank: 1 } as never, user('sf')), /Nom/);
  const r = bir.declareBirth(mother.encounterId, { bornAt: new Date(Date.now() - 3_600_000).toISOString(), sex: 'M', weightG: 3500, lengthCm: 51, headCm: 35, termWeeks: 40, termDays: 1, delivery: 'voie_basse', apgar1: 9, apgar5: 10, childBirthName: 'Tessier', childGivenNames: 'Noah', rank: 1, declarantName: '' }, user('sf'));
  assert.equal(Object.keys(r.documents).length, 3);
  assert.ok(get("SELECT 1 FROM patients WHERE id = ?", r.childId));
  assert.ok(get("SELECT 1 FROM tasks WHERE kind = 'naissance_declaration' AND ref = ?", r.id));
  assert.throws(() => bir.markScreening(r.id, user('sf')), /48 h/);
  const v = bir.listBirths().find((b) => b.id === r.id)!;
  assert.equal(v.pmsi.enfant.poidsNaissance, 3500);
  assert.ok(v.declarationDue.startsWith(addDays(parisDay(), 5)));
});

test('EIGS: timeline without identity; part 1 leaves only after clinician and quality validation', () => {
  const e = eig.listEigs()[0];
  assert.equal(e.status, 'brouillon');
  assert.ok(e.clinician && !e.quality);
  assert.ok(e.timeline.length >= 3);
  assert.ok(!JSON.stringify(e).includes('GIRARD'), 'no patient name in the declaration');
  assert.throws(() => eig.validateEigs(e.id, user('pharma') as never), /Validation par/);
  assert.equal(eig.validateEigs(e.id, user('qualite')), 'partie1_envoyee');
  assert.ok(get("SELECT 1 FROM outbox WHERE channel = 'signalement' AND ref = ?", e.id));
  assert.ok(get("SELECT 1 FROM tasks WHERE kind = 'eigs_partie2' AND ref = ? AND status = 'a_faire'", e.id));
});

test('dictation: ambient mode needs information and no objection; drafts stay outside the record until the author validates', async () => {
  const e = stayOf('Pyélonéphrite');
  await assert.rejects(() => dic.createDraft(e.id, { mode: 'ambiant', text: 'La patiente va mieux.' }, { id: user('dr.med').id, role: 'medecin' }), /informé/);
  await assert.rejects(() => dic.createDraft(e.id, { mode: 'dictee', audioBase64: Buffer.from('fake audio').toString('base64') }, { id: user('dr.med').id, role: 'medecin' }), /mode dégradé/);
  const d = await dic.createDraft(e.id, { mode: 'ambiant', text: 'Patiente apyrétique, douleurs lombaires disparues. Relais per os, sortie demain.', consent: { informed: true, noObjection: true } }, { id: user('dr.med').id, role: 'medecin' });
  const before = listClinical(e.patient_id, e.id).length;
  assert.throws(() => dic.validateDraft(d.id, '', user('dr.urg').id), /auteur/);
  dic.validateDraft(d.id, '', user('dr.med').id);
  assert.equal(listClinical(e.patient_id, e.id).length, before + 1);
  run('SELECT 1');
});
