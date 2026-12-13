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
import { markSeen, onTriage } from './modules/edtracking.ts';
import { requestOpinion } from './modules/opinions.ts';
import { createBedRequest, refuseBedRequest } from './modules/bedrequests.ts';
import { markMedicallyFit, setDelayReason, setForecastDate } from './modules/dischargeforecast.ts';
import { createMeasure, signDocument, startRestraint, renewRestraint, type Actor } from './modules/psy.ts';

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
  ['dr.psy', 'Antoine Lebrun', 'medecin', 'PSY', '10000000058'],
  ['dr.psy2', 'Claire Dumont', 'medecin', 'PSY', '10000000066'],
  ['ide.psy', 'Yasmine Benoît', 'infirmier', 'PSY', null],
  ['bureau.psy', 'Sylvie Carré', 'secretaire', 'PSY', null],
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
  for (const t of ['ed_tracking', 'ed_reevaluations', 'opinion_requests', 'bed_destinations', 'bed_requests', 'bed_request_events', 'planned_admissions', 'flow_history', 'ror_publications',
    'discharge_forecasts', 'discharge_forecast_events', 'psy_measures', 'psy_documents', 'psy_restraints', 'psy_restraint_decisions', 'sim_devices', 'device_nonces', 'devices', 'bed_events', 'outbox', 'workflow_runs', 'tasks', 'documents', 'clinical_items', 'movements', 'access_grants', 'coverages', 'beds', 'rooms', 'encounters', 'units', 'patients', 'sessions', 'users', 'audit_log', 'counters']) {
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
    ('CARDIO', 'Cardiologie', 'hospitalisation', '3e étage', 'ROR-DEMO-CARDIO'),
    ('PSY', 'Psychiatrie adulte', 'hospitalisation', '4e étage', 'ROR-DEMO-PSY')`);
  layout('URG', 'Box ', 8, 1, 'box');
  layout('UHCD', 'UHCD ', 6, 1, 'lit');
  layout('MED', 'Ch. 1', 8, 2, 'lit');
  layout('CHIR', 'Ch. 2', 6, 2, 'lit');
  layout('CARDIO', 'Ch. 3', 6, 2, 'lit');
  layout('PSY', 'Ch. 4', 8, 1, 'lit');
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

  await seedPhase1(ids, { e1, e2, e3, e4, e5, e7, e8, e9 });

  /* --- Connected-device fleet (simulated hardware) --- */
  for (const [kind, bedId] of [['bouton_lit', 'MED-B1A'], ['bouton_lit', 'MED-B2B'], ['bouton_lit', 'MED-B5B'], ['bouton_lit', 'CHIR-B2A'], ['balise_ble', 'URG-BR1'], ['balise_ble', 'URG-BR2']] as const) {
    const d = simPowerOn(kind);
    confirmPairing(d.serial, d.code, bedId, SYS);
    simCollectSecret(d.serial);
  }
  simPowerOn('bouton_lit'); // one device waiting to be paired by the bed manager
  run("INSERT INTO counters(name, value) VALUES ('seed_version', ?) ON CONFLICT(name) DO UPDATE SET value = excluded.value", SEED_VERSION);
}

const day = (offsetDays: number) => new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

/** Phase 1 demo data: bed-request thesaurus and history, ED ownership, opinions, discharge forecasts, psychiatry. */
async function seedPhase1(ids: Record<string, string>, enc: Record<string, { id: string; patientId: string }>) {
  const user = (u: string): Actor => get<Actor>('SELECT id, display_name, role, unit FROM users WHERE username = ?', u)!;

  // Destination thesaurus agreed between the ED and the wards (Poitiers / Nancy model): no negotiation by phone.
  const dest: [string, string, string][] = [
    ['sca', 'Douleur thoracique / syndrome coronarien', 'CARDIO'], ['ic', 'Insuffisance cardiaque', 'CARDIO'], ['trouble_rythme', 'Trouble du rythme', 'CARDIO'],
    ['pneumopathie', 'Pneumopathie, infection respiratoire', 'MED'], ['chute_age', 'Chute de la personne âgée, perte d\'autonomie', 'MED'], ['infection', 'Infection (urinaire, cutanée…)', 'MED'],
    ['decompensation', 'Décompensation de maladie chronique', 'MED'], ['fracture', 'Fracture, traumatologie', 'CHIR'], ['post_op', 'Pathologie chirurgicale orthopédique', 'CHIR'],
    ['surveillance', 'Surveillance de moins de 24 h', 'UHCD'], ['psy', 'Crise psychiatrique', 'PSY'],
  ];
  dest.forEach(([code, label, unit], i) => run('INSERT INTO bed_destinations(code, label, unit, ord) VALUES (?,?,?,?)', code, label, unit, i));

  // 8 weeks of ED admissions per unit (fictitious), more on Mondays: feeds the BJML.
  const base: Record<string, number> = { MED: 4, CARDIO: 2, CHIR: 2, UHCD: 6, PSY: 1 };
  for (let d = 1; d <= 56; d++) {
    const dt = new Date(Date.now() - d * 86_400_000);
    const monday = dt.getDay() === 1 ? 2 : 0;
    for (const [unit, n] of Object.entries(base)) run('INSERT INTO flow_history(day, unit, ed_admissions) VALUES (?,?,?)', dt.toISOString().slice(0, 10), unit, n + monday + ((d * 7 + unit.length) % 3));
  }
  for (const [unit, label] of [['CHIR', 'Prothèse totale de hanche (programmée)'], ['CHIR', 'Ostéosynthèse de poignet (programmée)'], ['CARDIO', 'Coronarographie programmée'], ['MED', 'Bilan d\'anémie programmé']]) {
    run('INSERT INTO planned_admissions(id, unit, planned_date, label) VALUES (?,?,?,?)', crypto.randomUUID(), unit, day(1), label);
  }

  // ED: named owners and clocks. e4 was seen by the doctor; e5 (tri 2) waits for its first medical contact.
  onTriage(enc.e4.id, ids.ioa, ago(4.8));
  markSeen(enc.e4.id, { id: ids['dr.urg'], role: 'medecin' });
  run('UPDATE ed_tracking SET first_medical_at = ?, last_reeval_at = ? WHERE encounter_id = ?', ago(4.2), ago(1.5), enc.e4.id);
  onTriage(enc.e5.id, ids.ioa);

  // Opinion requested by the ED from cardiology for the chest pain (no phone call).
  const op = requestOpinion(enc.e5.id, 'CARDIO', 'urgent', 'Douleur thoracique constrictive, ECG : sus-décalage ST inférieur douteux, troponine en cours. Avis sur l\'indication de coronarographie et l\'orientation.', user('dr.urg'));
  run('UPDATE opinion_requests SET requested_at = ? WHERE id = ?', ago(0.6), op);

  // Bed requests: chest pain to cardiology; the UHCD patient to medicine, already refused once.
  createBedRequest(enc.e5.id, { destination: 'sca', note: 'Scope souhaité' }, user('dr.urg'));
  const rq = createBedRequest(enc.e7.id, { destination: 'chute_age' }, user('dr.urg'));
  run('UPDATE bed_requests SET requested_at = ? WHERE id = ?', ago(9), rq);
  run('UPDATE bed_request_events SET at = ? WHERE request_id = ?', ago(9), rq);
  refuseBedRequest(rq, 'lit_ferme', ids['ide.med'], 'MED');
  // A month of refusal history (evidence for the bed-management committee).
  for (const [unit, reason, h] of [['MED', 'pas_de_lit', 50], ['MED', 'lit_ferme', 120], ['CARDIO', 'hors_specialite', 200], ['MED', 'pas_de_lit', 300], ['CHIR', 'avis_manquant', 410], ['MED', 'isolement', 500]] as const) {
    run("INSERT INTO bed_request_events(request_id, kind, unit, reason, actor, at) VALUES ('historique', 'refus', ?, ?, ?, ?)", unit, reason, SYS, ago(h));
  }

  // Forecast discharge dates; one patient medically fit for 2 days, waiting for a rehab bed (reason given),
  // another fit since yesterday without a reason yet (raises a task).
  const drMed = ids['dr.med'], drCardio = ids['dr.cardio'];
  setForecastDate(enc.e1.id, day(1), drMed);
  markMedicallyFit(enc.e1.id, drMed);
  run('UPDATE discharge_forecasts SET fit_at = ? WHERE encounter_id = ?', ago(50), enc.e1.id);
  setDelayReason(enc.e1.id, 'smr', 'Dossier Trajectoire envoyé à 3 SMR, une réponse positive pour demain', drMed);
  setForecastDate(enc.e2.id, day(3), drMed);
  setForecastDate(enc.e3.id, day(1), drMed);
  setForecastDate(enc.e8.id, day(0), drCardio);
  markMedicallyFit(enc.e8.id, drCardio);
  run('UPDATE discharge_forecasts SET fit_at = ? WHERE encounter_id = ?', ago(26), enc.e8.id);
  setForecastDate(enc.e9.id, day(2), drCardio);

  // Psychiatry: four measures at different stages of the legal timeline.
  const psy = user('dr.psy'), psy2 = user('dr.psy2'), bureau = user('bureau.psy'), urgDoc = user('dr.urg');
  const backdateMeasure = (id: string, hours: number) => run('UPDATE psy_measures SET started_at = ? WHERE id = ?', ago(hours), id);
  const sign = (m: string, kind: string, text: string, u: Actor, hoursAgo: number, extra: { authorName?: string; documentDate?: string } = {}) => {
    const d = signDocument(m, kind, { text, ...extra }, u);
    run('UPDATE psy_documents SET signed_at = ? WHERE id = ?', ago(hoursAgo), d);
  };
  const patient = (birthName: string, givenNames: string, sex: 'M' | 'F', birthDate: string) => createPatient({ birthName, givenNames, sex, birthDate }, SYS, 'carte_vitale');

  // SDT admitted 4 days ago: everything signed up to the 72 h step; the judge must be seized by day 8.
  const p1 = patient('LAMBERT', 'Julien', 'M', '1990-03-11');
  const e1 = createEncounter(p1.id, 'hospitalisation', 'PSY', { reason: 'Épisode délirant aigu, soins à la demande d\'un tiers' }, SYS);
  backdate(e1.id, 98); assignBed(e1.id, 'PSY-B1', SYS);
  const m1 = createMeasure(p1.id, 'SDT', e1.id, { name: 'Mme Lambert (mère)', relation: 'Mère' }, bureau);
  backdateMeasure(m1, 98);
  sign(m1, 'demande_tiers', 'Demande manuscrite de la mère du patient, datée et signée, pièce d\'identité jointe.', bureau, 98, { authorName: 'Mme Lambert (mère)' });
  sign(m1, 'certificat_initial_1', 'Certificat du médecin traitant : délire de persécution, refus de soins, mise en danger.', bureau, 98, { authorName: 'Dr Remy Vidal (médecin extérieur)', documentDate: day(-4) });
  sign(m1, 'certificat_initial_2', 'Second certificat : troubles rendant impossible le consentement, état imposant des soins immédiats.', urgDoc, 97.5);
  sign(m1, 'decision_admission', 'Décision d\'admission en soins psychiatriques à la demande d\'un tiers.', bureau, 97);
  sign(m1, 'examen_somatique', 'Examen somatique complet sans particularité ; bilan biologique normal.', psy2, 90);
  sign(m1, 'certificat_24h', 'Persistance des idées délirantes, adhésion partielle aux soins ; maintien nécessaire.', psy, 76);
  sign(m1, 'certificat_72h', 'Amélioration partielle, hospitalisation complète à poursuivre.', psy, 28);
  sign(m1, 'notification_droits', 'Patient informé de ses droits et des décisions, remise du livret.', bureau, 27);
  sign(m1, 'decision_maintien', 'Décision de maintien en hospitalisation complète.', bureau, 26);

  // SPI admitted 20 hours ago: the 24 h certificate and the family information are due soon.
  const p2 = patient('MARCHAND', 'Léa', 'F', '1998-11-02');
  const e2 = createEncounter(p2.id, 'hospitalisation', 'PSY', { reason: 'Crise suicidaire, péril imminent' }, SYS);
  backdate(e2.id, 20); assignBed(e2.id, 'PSY-B3', SYS);
  const m2 = createMeasure(p2.id, 'SPI', e2.id, null, bureau);
  backdateMeasure(m2, 20);
  sign(m2, 'certificat_initial_1', 'Certificat du médecin régulateur : péril imminent, absence de tiers joignable.', bureau, 20, { authorName: 'Dr Hugo Masson (SAMU, extérieur)' });
  sign(m2, 'decision_admission', 'Décision d\'admission pour péril imminent.', bureau, 19.5);
  sign(m2, 'examen_somatique', 'Examen somatique : plaies superficielles des avant-bras, pas d\'autre lésion.', psy2, 15);
  // Isolation decided 10 h ago, renewed once: the current 12 h period ends in 2 h.
  const iso = startRestraint(p2.id, 'isolement', 'Agitation avec auto-agressivité, échec des mesures alternatives.', m2, psy);
  run('UPDATE psy_restraints SET started_at = ?, current_until = ? WHERE id = ?', ago(10), ahead(2), iso);
  run('UPDATE psy_restraint_decisions SET at = ?, until = ? WHERE restraint_id = ?', ago(10), ahead(2), iso);

  // SDRE admitted 3 days ago; the 72 h certificate is late.
  const p3 = patient('GAUTIER', 'Sébastien', 'M', '1982-06-23');
  const e3 = createEncounter(p3.id, 'hospitalisation', 'PSY', { reason: 'Troubles du comportement sur la voie publique, arrêté préfectoral' }, SYS);
  backdate(e3.id, 75); assignBed(e3.id, 'PSY-B5', SYS);
  const m3 = createMeasure(p3.id, 'SDRE', e3.id, null, bureau);
  backdateMeasure(m3, 75);
  sign(m3, 'arrete_prefet', 'Arrêté préfectoral d\'admission en soins psychiatriques, sur certificat d\'un psychiatre extérieur.', bureau, 75, { authorName: 'Préfecture (démo)' });
  sign(m3, 'examen_somatique', 'Examen somatique complet : pas d\'anomalie.', urgDoc, 70);
  sign(m3, 'certificat_24h', 'Discours désorganisé, hostilité ; soins à poursuivre.', psy2, 52);
  void renewRestraint;
}

/** Bump when the demo data changes: running deployments then reset to the new demo data. */
export const SEED_VERSION = 3;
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
