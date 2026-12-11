import crypto from 'node:crypto';
import { db, get, now, run } from './db.ts';
import { hashPassword } from './auth.ts';
import { emit } from './events.ts';
import './workflows.ts';
import { createPatient, updatePatient, type Identity } from './modules/identity.ts';
import { insiSearch, readCarteVitale } from './modules/national.ts';
import { saveCoverage } from './modules/coverage.ts';
import { addClinical, assignBed, createEncounter, planDischarge, triage } from './modules/encounters.ts';
import { confirmPairing } from './modules/devices.ts';
import { simCollectSecret, simPowerOn } from './modules/simulator.ts';
import { setCapacity } from './modules/beds.ts';
import { getPatient } from './modules/identity.ts';

/** Fictitious demonstration data. No real person, hospital or practitioner is represented. */

const DEMO_PASSWORD = 'demo';
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const ahead = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

const USERS = [
  ['accueil', 'Isabelle Leroy', 'accueil', null, null],
  ['ioa', 'Thomas Durand', 'ioa', 'URG', null],
  ['ide.urg', 'Camille Roux', 'infirmier', 'URG', null],
  ['ide.med', 'Julien Fabre', 'infirmier', 'MED', null],
  ['dr.urg', 'Hélène Garnier', 'medecin', 'URG', '10000000017'],
  ['dr.med', 'Karim Haddad', 'medecin', 'MED', '10000000025'],
  ['dr.cardio', 'Inès Mercier', 'medecin', 'CARDIO', '10000000041'],
  ['secretariat', 'Marion Blanc', 'secretaire', null, null],
  ['lits', 'Olivier Perrin', 'gestionnaire_lits', null, null],
  ['idv', 'Nathalie Colin', 'identitovigilance', null, null],
  ['dim', 'Paul Renaud', 'dim', null, '10000000033'],
  ['rssi', 'Sarah Lambert', 'rssi', null, null],
] as const;

function layout(unit: string, prefix: string, count: number, bedsPerRoom: number, kind: string) {
  const perRow = Math.ceil(count / 2);
  const w = Math.floor(960 / perRow);
  for (let i = 0; i < count; i++) {
    const top = i < perRow;
    const col = top ? i : i - perRow;
    const x = 20 + col * w, y = top ? 20 : 300, h = 170;
    const roomId = `${unit}-R${i + 1}`;
    const label = kind === 'box' ? `Box ${i + 1}` : prefix.endsWith(' ') ? `${prefix}${i + 1}` : `${prefix}${String(i + 1).padStart(2, '0')}`;
    run('INSERT INTO rooms(id, unit, label, x, y, w, h, zone_beacon) VALUES (?,?,?,?,?,?,?,?)', roomId, unit, label, x, y, w - 10, h, `BCN-${roomId}`);
    for (let b = 0; b < bedsPerRoom; b++) {
      const bedLabel = kind === 'box' || bedsPerRoom === 1 ? label : `${label}-${b === 0 ? 'P' : 'F'}`;
      const bx = x + (bedsPerRoom === 1 ? (w - 10) / 2 - 30 : 20 + b * ((w - 10) / 2));
      run('INSERT INTO beds(id, unit, room_id, label, kind, status, status_since, x, y) VALUES (?,?,?,?,?,?,?,?,?)',
        `${unit}-B${i + 1}${bedsPerRoom > 1 ? String.fromCharCode(65 + b) : ''}`, unit, roomId, bedLabel, kind, 'libre', now(), Math.round(bx), y + 60);
    }
  }
}

function wipe() {
  for (const t of ['sim_devices', 'device_nonces', 'devices', 'bed_events', 'outbox', 'workflow_runs', 'tasks', 'documents', 'clinical_items', 'movements', 'access_grants', 'coverages', 'beds', 'rooms', 'encounters', 'units', 'patients', 'sessions', 'users', 'audit_log', 'counters']) {
    db.exec(`DELETE FROM ${t}`);
  }
}

const SYS = 'initialisation';
const urg = { id: '', name: 'Hélène Garnier', rpps: '10000000017' };
const med = { id: '', name: 'Karim Haddad', rpps: '10000000025' };

function fromCard(cardId: string, extra: Partial<Identity>, qualify = true) {
  const card = readCarteVitale(cardId)!;
  const b = card.beneficiary;
  const p = createPatient({ birthName: b.birthName, givenNames: b.givenNames, sex: b.sex, birthDate: b.birthDate, address: b.address, ...extra }, SYS, 'carte_vitale');
  if (qualify) {
    const r = insiSearch({ birthName: b.birthName, firstGivenName: b.givenNames.split(' ')[0], sex: b.sex, birthDate: b.birthDate });
    if (r.found) updatePatient(p.id, { ...r.traits, ins: { ...r.ins, retrievedAt: now() } }, SYS, 'insi');
    updatePatient(p.id, { idDocument: { type: 'CNI', checkedBy: 'Isabelle Leroy', checkedAt: now() } }, SYS, 'piece_identite');
  }
  return { patient: getPatient(p.id)!, card };
}

function backdate(encId: string, hours: number) {
  run('UPDATE encounters SET arrival_at = ? WHERE id = ?', ago(hours), encId);
  run('UPDATE movements SET at = ? WHERE encounter_id = ?', ago(hours), encId);
}

function clin(patientId: string, encId: string, kind: string, data: Record<string, unknown>, author: { id: string; role: string }, hoursAgo: number) {
  const id = addClinical(patientId, encId, kind, data, author);
  run('UPDATE clinical_items SET created_at = ? WHERE id = ?', ago(hoursAgo), id);
}

export async function seed() {
  wipe();
  const ids: Record<string, string> = {};
  const demoHash = hashPassword(DEMO_PASSWORD); // one hash for the shared public demo password: faster start-up
  for (const [username, name, role, unit, rpps] of USERS) {
    const id = crypto.randomUUID();
    ids[username] = id;
    run('INSERT INTO users(id, username, display_name, role, unit, rpps, password_hash, created_at) VALUES (?,?,?,?,?,?,?,?)', id, username, name, role, unit, rpps, demoHash, now());
  }
  urg.id = ids['dr.urg']; med.id = ids['dr.med'];
  const drUrg = { id: ids['dr.urg'], role: 'Médecin' };
  const drMed = { id: ids['dr.med'], role: 'Médecin' };
  const ideMed = { id: ids['ide.med'], role: 'Infirmier(ère) de service' };
  const ideUrg = { id: ids['ide.urg'], role: 'Infirmier(ère) de service' };

  run(`INSERT INTO units(code, name, kind, floor, ror_id) VALUES
    ('URG', 'Urgences adultes', 'urgences', 'RDC', 'ROR-DEMO-URG'),
    ('UHCD', 'UHCD (courte durée)', 'hospitalisation', 'RDC', 'ROR-DEMO-UHCD'),
    ('MED', 'Médecine polyvalente', 'hospitalisation', '1er étage', 'ROR-DEMO-MED'),
    ('CHIR', 'Chirurgie orthopédique', 'hospitalisation', '2e étage', 'ROR-DEMO-CHIR'),
    ('CARDIO', 'Cardiologie', 'hospitalisation', '3e étage', 'ROR-DEMO-CARDIO')`);
  layout('URG', 'Box ', 8, 1, 'box');
  layout('UHCD', 'UHCD ', 6, 1, 'lit');
  layout('MED', 'Ch. 1', 8, 2, 'lit');
  layout('CHIR', 'Ch. 2', 6, 2, 'lit');
  layout('CARDIO', 'Ch. 3', 6, 2, 'lit');
  for (let i = 1; i <= 4; i++) {
    run('INSERT INTO beds(id, unit, room_id, label, kind, status, status_since, x, y, zone) VALUES (?,?,?,?,?,?,?,?,?,?)', `URG-BR${i}`, 'URG', null, `Brancard ${i}`, 'brancard', 'libre', now(), 80 + i * 150, 230, 'Couloir urgences');
  }

  /* --- Medicine ward --- */
  const dubois = fromCard('1', {
    phone: '06 12 34 56 78', gp: { name: 'Dr Anne Morel', rpps: '10000000041', mssante: 'anne.morel@demo.mssante.fr', city: 'Lyon' },
    trustedPerson: { name: 'Martine Dubois', relation: 'Épouse', phone: '06 98 76 54 32' }, occupation: 'Retraité',
  });
  const s1 = { amo: dubois.card.amo, amc: { name: 'Mutuelle Démo Santé', number: '99999999', contract: 'Formule Hospi+', roc: true, source: 'carte_mutuelle' } };
  saveCoverage(dubois.patient, s1);
  const e1 = createEncounter(dubois.patient.id, 'hospitalisation', 'MED', { reason: 'Pneumopathie aiguë communautaire', arrivalMode: 'Transfert depuis les urgences' }, SYS);
  backdate(e1.id, 74);
  assignBed(e1.id, 'MED-B1A', SYS);
  clin(dubois.patient.id, e1.id, 'allergie', { substance: 'Pénicillines', reaction: 'Éruption cutanée (2015)' }, drMed, 73);
  clin(dubois.patient.id, e1.id, 'diagnostic', { label: 'Pneumopathie franche lobaire inférieure droite' }, drMed, 72);
  clin(dubois.patient.id, e1.id, 'note', { title: 'Observation d\'entrée', text: 'Patient de 75 ans, BPCO stade 2, diabète de type 2. Consulte pour fièvre à 39,2 °C depuis 3 jours, toux productive et dyspnée. Crépitants en base droite. SpO2 91 % en air ambiant. Radiographie : opacité lobaire inférieure droite. CRP 182 mg/L. Antibiothérapie par lévofloxacine (allergie aux pénicillines) et oxygénothérapie 2 L/min.' }, drMed, 72);
  clin(dubois.patient.id, e1.id, 'resultat', { label: 'CRP', value: '182 mg/L', comment: 'à l\'entrée' }, drMed, 71);
  clin(dubois.patient.id, e1.id, 'note', { title: 'Transmission infirmière', text: 'Nuit calme. Apyrétique depuis ce matin. Oxygène diminué à 1 L/min, SpO2 94 %. Glycémies capillaires entre 1,4 et 2,1 g/L sous insuline.' }, ideMed, 48);
  clin(dubois.patient.id, e1.id, 'resultat', { label: 'CRP', value: '64 mg/L', comment: 'J3' }, drMed, 24);
  clin(dubois.patient.id, e1.id, 'note', { title: 'Visite J3', text: 'Évolution favorable : apyrexie depuis 48 heures, sevrage de l\'oxygène, SpO2 95 % en air ambiant. Relais per os de la lévofloxacine pour une durée totale de 7 jours. Déconditionnement à l\'effort : demande de SMR pour réadaptation respiratoire.' }, drMed, 20);
  clin(dubois.patient.id, e1.id, 'traitement', { name: 'Lévofloxacine 500 mg', dose: '1 comprimé par jour', duration: '4 jours', context: 'sortie' }, drMed, 20);
  clin(dubois.patient.id, e1.id, 'traitement', { name: 'Metformine 1000 mg', dose: '1 comprimé matin et soir', duration: 'au long cours', context: 'sortie', change: 'reprise à la sortie (suspendue pendant le séjour)' }, drMed, 20);
  clin(dubois.patient.id, e1.id, 'traitement', { name: 'Tiotropium', dose: '1 inhalation par jour', duration: 'au long cours', context: 'sortie' }, drMed, 20);
  planDischarge(e1.id, { destination: 'smr', plannedAt: ahead(26), destinationDetail: 'SMR respiratoire Les Tilleuls (démo)', followUp: 'Consultation de pneumologie à 6 semaines avec radiographie de contrôle.', transport: { needed: true, mode: 'vsl', reason: 'Transfert vers SMR, fatigabilité à l\'effort', seated: true } }, SYS);
  await emit('encounter.discharge_planned', { id: e1.id, author: med }, 'dr.med');

  const bernard = fromCard('3', { phone: '05 56 00 00 00', gp: { name: 'Dr Luc Fontaine', mssante: 'luc.fontaine@demo.mssante.fr', city: 'Bordeaux' } });
  saveCoverage(bernard.patient, { amo: bernard.card.amo, amc: null });
  await emit('coverage.checked', { patientId: bernard.patient.id }, SYS);
  const e2 = createEncounter(bernard.patient.id, 'hospitalisation', 'MED', { reason: 'Chute à domicile, perte d\'autonomie' }, SYS);
  backdate(e2.id, 30);
  assignBed(e2.id, 'MED-B3A', SYS);
  clin(bernard.patient.id, e2.id, 'note', { title: 'Observation', text: 'Patient de 88 ans, chute mécanique sans perte de connaissance, pas de fracture à l\'imagerie. Évaluation gériatrique et sociale en cours.' }, drMed, 29);

  const lefevre = fromCard('4', { phone: '03 20 00 00 00', email: 'sophie.lefevre@example.org', occupation: 'Professeure des écoles', employer: 'Éducation nationale (démo)', gp: { name: 'Dr Claire Vasseur', mssante: 'claire.vasseur@demo.mssante.fr', city: 'Lille' } });
  saveCoverage(lefevre.patient, { amo: lefevre.card.amo, amc: { name: 'Mutuelle Régionale Démo', number: '88888888', contract: 'Essentiel', roc: false, source: 'carte_mutuelle' } });
  await emit('coverage.checked', { patientId: lefevre.patient.id }, SYS);
  const e3 = createEncounter(lefevre.patient.id, 'hospitalisation', 'MED', { reason: 'Pyélonéphrite aiguë' }, SYS);
  backdate(e3.id, 52);
  assignBed(e3.id, 'MED-B5B', SYS);
  clin(lefevre.patient.id, e3.id, 'note', { title: 'Observation d\'entrée', text: 'Patiente de 47 ans, fièvre à 39 °C, douleur lombaire gauche, bandelette urinaire positive. Échographie rénale sans obstacle. Ceftriaxone IV.' }, drMed, 51);
  clin(lefevre.patient.id, e3.id, 'note', { title: 'Visite', text: 'Apyrexie à 48 heures, douleurs contrôlées. ECBU : E. coli sensible. Relais per os possible, sortie à domicile demain.' }, drMed, 4);
  clin(lefevre.patient.id, e3.id, 'traitement', { name: 'Ciprofloxacine 500 mg', dose: '1 comprimé matin et soir', duration: '7 jours', context: 'sortie' }, drMed, 4);
  planDischarge(e3.id, { destination: 'domicile', plannedAt: ahead(20), followUp: 'ECBU de contrôle à 48 heures de la fin du traitement si persistance des symptômes.', workStop: { needed: true, days: 7 } }, SYS);
  await emit('encounter.discharge_planned', { id: e3.id, author: med }, 'dr.med');

  /* --- Emergency department --- */
  const martin = fromCard('0', { phone: '06 01 02 03 04', gp: { name: 'Dr Pierre Lemoine', mssante: 'pierre.lemoine@demo.mssante.fr', city: 'Paris' }, occupation: 'Ingénieure' });
  saveCoverage(martin.patient, { amo: martin.card.amo, amc: { name: 'Mutuelle Démo Santé', number: '99999999', contract: 'Formule Hospi+', roc: true, source: 'carte_mutuelle' } });
  const e4 = createEncounter(martin.patient.id, 'urgence', 'URG', { reason: 'Douleur lombaire droite brutale', arrivalMode: 'Moyens personnels' }, SYS);
  backdate(e4.id, 5);
  triage(e4.id, { level: '3B', vitals: { TA: '142/88', FC: '96', SpO2: '98 %', 'T°': '37,1' }, pain: '8/10', note: 'Douleur lombaire droite irradiant vers l\'aine, nausées.' }, 'Thomas Durand');
  assignBed(e4.id, 'URG-B2', SYS);
  clin(martin.patient.id, e4.id, 'note', { title: 'Examen médical', text: 'Colique néphrétique droite probable. Bandelette : hématurie. Antalgie par kétoprofène et paracétamol IV avec soulagement à 2/10. Scanner : calcul urétéral droit de 4 mm, sans dilatation majeure. Créatinine normale.' }, drUrg, 3);
  clin(martin.patient.id, e4.id, 'resultat', { label: 'Créatinine', value: '68 µmol/L' }, drUrg, 3);
  clin(martin.patient.id, e4.id, 'traitement', { name: 'Kétoprofène 100 mg', dose: '1 comprimé matin et soir au repas', duration: '5 jours', context: 'sortie' }, drUrg, 1);
  clin(martin.patient.id, e4.id, 'traitement', { name: 'Paracétamol 1 g', dose: '1 comprimé jusqu\'à 4 fois par jour', duration: '5 jours', context: 'sortie' }, drUrg, 1);

  const benali = fromCard('6', { phone: '04 91 00 00 00', gp: { name: 'Dr Samir Aït', city: 'Marseille' } });
  saveCoverage(benali.patient, { amo: benali.card.amo, amc: { name: 'Mutuelle Démo Santé', number: '99999999', contract: 'Formule Hospi+', roc: true, source: 'carte_mutuelle' } });
  const e5 = createEncounter(benali.patient.id, 'urgence', 'URG', { reason: 'Douleur thoracique', arrivalMode: 'SMUR' }, SYS);
  backdate(e5.id, 1);
  triage(e5.id, { level: '2', vitals: { TA: '165/95', FC: '108', SpO2: '95 %' }, pain: '6/10', note: 'Douleur rétrosternale constrictive depuis 45 minutes.' }, 'Thomas Durand');
  assignBed(e5.id, 'URG-B1', SYS);
  clin(benali.patient.id, e5.id, 'constantes', { TA: '165/95', FC: '108' }, ideUrg, 1);

  // Just arrived: identity typed quickly at the desk, still provisional, no insurance checked.
  const moreau = createPatient({ birthName: 'MOREAU', givenNames: 'Lucas', sex: 'M', birthDate: '2001-09-14', phone: '07 11 22 33 44' }, 'accueil', 'saisie');
  const e6 = createEncounter(moreau.id, 'urgence', 'URG', { reason: 'Traumatisme de la cheville droite (football)', arrivalMode: 'Moyens personnels' }, 'accueil');
  backdate(e6.id, 0.3);
  await emit('encounter.created', { id: e6.id }, 'accueil');
  run('UPDATE beds SET status = ?, encounter_id = ?, status_since = ? WHERE id = ?', 'occupe', e6.id, now(), 'URG-BR2');
  run('UPDATE encounters SET bed_id = ? WHERE id = ?', 'URG-BR2', e6.id);

  // Short-stay unit (UHCD): observation after a fall, from the emergency department.
  const girard = createPatient({ birthName: 'GIRARD', givenNames: 'Élodie Marie', sex: 'F', birthDate: '1949-04-18', phone: '01 45 00 00 00', address: { line: '4 rue des Lilas', postalCode: '75020', city: 'Paris' }, gp: { name: 'Dr Paul Roche', mssante: 'paul.roche@demo.mssante.fr' } }, SYS, 'carte_vitale');
  const e7 = createEncounter(girard.id, 'hospitalisation', 'UHCD', { reason: 'Surveillance après chute, traumatisme crânien léger' }, SYS);
  backdate(e7.id, 14);
  assignBed(e7.id, 'UHCD-B2', SYS);
  clin(girard.id, e7.id, 'note', { title: 'Admission UHCD', text: 'Patiente de 77 ans sous anticoagulant, chute de sa hauteur, scanner cérébral normal. Surveillance neurologique 24 heures.' }, drUrg, 13);

  // Cardiology (3rd floor).
  const rousseau = createPatient({ birthName: 'ROUSSEAU', givenNames: 'Marcel André', sex: 'M', birthDate: '1946-08-02', phone: '01 43 00 00 00', address: { line: '19 boulevard Voltaire', postalCode: '75011', city: 'Paris' } }, SYS, 'carte_vitale');
  const e8 = createEncounter(rousseau.id, 'hospitalisation', 'CARDIO', { reason: 'Insuffisance cardiaque décompensée' }, SYS);
  backdate(e8.id, 40);
  assignBed(e8.id, 'CARDIO-B2A', SYS);
  const e9p = createPatient({ birthName: 'FONTAINE', givenNames: 'Jacqueline', sex: 'F', birthDate: '1952-01-27' }, SYS, 'carte_vitale');
  const e9 = createEncounter(e9p.id, 'hospitalisation', 'CARDIO', { reason: 'Fibrillation atriale rapide' }, SYS);
  backdate(e9.id, 20);
  assignBed(e9.id, 'CARDIO-B4B', SYS);

  // Planted duplicate: a qualified identity, then the same person re-created in a hurry with a variant.
  const nguyen = fromCard('2', { phone: '06 55 44 33 22', gp: { name: 'Dr Omar Belkacem', city: 'Saint-Denis' } });
  saveCoverage(nguyen.patient, { amo: nguyen.card.amo, amc: null });
  const dup = createPatient({ birthName: 'NGUYEN', givenNames: 'Lan', sex: 'F', birthDate: '1992-07-25', phone: '06 55 44 33 22' }, 'accueil', 'saisie');
  await emit('patient.saved', { id: dup.id }, 'accueil');

  /* --- Bed states --- */
  setCapacity('MED-B7A', 'ferme_personnel', SYS, 'Effectif infirmier de nuit insuffisant');
  setCapacity('MED-B7B', 'ferme_personnel', SYS, 'Effectif infirmier de nuit insuffisant');
  setCapacity('CHIR-B6A', 'ferme_travaux', SYS, 'Réfection de la salle d\'eau');
  // A bed whose patient just left, and one being cleaned (gives turnaround history).
  run("UPDATE beds SET status = 'libere', status_since = ? WHERE id = 'MED-B2B'", ago(0.8));
  run("INSERT INTO bed_events(bed_id, from_status, to_status, source, detail, at, actor) VALUES ('MED-B2B', 'occupe', 'libere', 'dossier', 'sortie enregistrée', ?, ?)", ago(0.8), SYS);
  run("UPDATE beds SET status = 'nettoyage', status_since = ? WHERE id = 'CHIR-B2A'", ago(0.4));
  for (const [bed, h1, h2] of [['CHIR-B3A', 30, 29.2], ['MED-B4A', 20, 18.9], ['MED-B6B', 9, 8.4]] as const) {
    run("INSERT INTO bed_events(bed_id, from_status, to_status, source, detail, at, actor) VALUES (?, 'occupe', 'libere', 'dossier', 'sortie', ?, ?)", bed, ago(h1), SYS);
    run("INSERT INTO bed_events(bed_id, from_status, to_status, source, detail, at, actor) VALUES (?, 'nettoyage', 'libre', 'dispositif', 'bouton : nettoyage terminé', ?, ?)", bed, ago(h2), SYS);
  }

  /* --- Connected-device fleet (simulated hardware) --- */
  for (const [kind, bedId] of [['bouton_lit', 'MED-B1A'], ['bouton_lit', 'MED-B2B'], ['bouton_lit', 'MED-B5B'], ['bouton_lit', 'CHIR-B2A'], ['balise_ble', 'URG-BR1'], ['balise_ble', 'URG-BR2']] as const) {
    const d = simPowerOn(kind);
    confirmPairing(d.serial, d.code, bedId, SYS);
    simCollectSecret(d.serial);
  }
  simPowerOn('bouton_lit'); // one device waiting to be paired by the bed manager
  run("INSERT INTO counters(name, value) VALUES ('seed_version', ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value", SEED_VERSION);
}

/** Bump when the demo data changes: running deployments then reset to the new demo data. */
export const SEED_VERSION = 2;
export const seedIsCurrent = () => (get<{ value: number }>("SELECT value FROM counters WHERE name = 'seed_version'")?.value ?? 0) === SEED_VERSION;

export async function seedIfEmpty() {
  const n = get<{ n: number }>('SELECT COUNT(*) AS n FROM users')?.n ?? 0;
  if (n === 0 || !seedIsCurrent()) {
    console.log('  Initialisation des données de démonstration…');
    await seed();
  }
}

if (process.argv[1]?.endsWith('seed.ts') && process.argv.includes('--reset')) {
  await seed();
  console.log('Données de démonstration réinitialisées.');
}
