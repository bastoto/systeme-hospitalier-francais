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
import { sealJson } from './crypto/envelope.ts';
import { discharge } from './modules/encounters.ts';
import { generateDocument, validateDocument } from './modules/documents.ts';
import { answerTarget, createOrientation, DIRECTORY as ORI_DIR, sendOrientation, signPart, updateChecklistItem, updatePart } from './modules/orientation.ts';
import { CARRIERS as TRANSPORT_CARRIERS, orderTransport, prescribeTransport } from './modules/transport.ts';
import { cancelCase, programCase, requestCase, ROOMS as TH_ROOMS, setHold, validateAnaesthesia } from './modules/theatre.ts';
import { saveRpu } from './modules/rpu.ts';
import { addDays, parisDay, parisISO, weekday } from './modules/time.ts';
import { decideImaging, reportImaging, requestImaging } from './modules/imaging.ts';
import { deliver as deliverBlood, orderBlood } from './modules/transfusion.ts';
import { startReconciliation, updateBmo } from './modules/reconciliation.ts';
import { CODES as ROSTER_CODES, openReplacement, setShift } from './modules/roster.ts';
import { createRcp, updateRcp } from './modules/rcp.ts';
import { declareBirth } from './modules/birth.ts';
import { draftEigs, validateEigs } from './modules/eigs.ts';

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
  ['secr.chir', 'Aurélie Masson', 'secretaire', 'CHIR', null],
  ['dr.chir', 'Marc Delorme', 'medecin', 'CHIR', '10000000074'],
  ['dr.anest', 'Nadia Ferrand', 'medecin', 'BLOC', '10000000082'],
  ['cadre.bloc', 'Laurence Boyer', 'cadre', 'BLOC', null],
  ['social', 'Agnès Morin', 'assistant_social', null, null],
  ['dr.radio', 'Vincent Aubry', 'medecin', 'IMG', '10000000090'],
  ['pharma', 'Bruno Lefort', 'pharmacien', null, null],
  ['ide.cardio', 'Sophie Arnaud', 'infirmier', 'CARDIO', null],
  ['cadre.med', 'Christine Lemaire', 'cadre', 'MED', null],
  ['sf', 'Lucie Perret', 'sage_femme', 'MAT', null],
  ['qualite', 'Bertrand Joly', 'qualite', null, null],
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
  for (const t of ['orientation_requests', 'orientation_targets', 'discharge_checklists', 'transport_orders', 'theatre_cases', 'theatre_sessions', 'patient_messages', 'rpu', 'coding', 'invoices', 'indicator_reports',
    'imaging_requests', 'blood_orders', 'med_reconciliations', 'staff', 'shifts', 'replacement_requests', 'time_events', 'rcp_files', 'births', 'eigs_reports', 'ed_tracking', 'ed_reevaluations', 'opinion_requests', 'bed_destinations', 'bed_requests', 'bed_request_events', 'planned_admissions', 'flow_history', 'ror_publications',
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
    ('PSY', 'Psychiatrie adulte', 'hospitalisation', '4e étage', 'ROR-DEMO-PSY'),
    ('MAT', 'Maternité', 'hospitalisation', '5e étage', 'ROR-DEMO-MAT')`);
  layout('MAT', 'Ch. 5', 6, 1, 'lit');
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
  await seedPhase2(ids, { e1, e2, e3, e4, e5 });
  await seedPhase3({ e2, e5, e7, e8 });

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

/* ---------------- Phase 2 demo data ---------------- */

const SYNTH = (text: string) => ({ paragraphs: [{ text, sources: ['N1'] }], followUp: ['Consultation de contrôle avec le médecin traitant.'], vigilance: [], warnings: [], generatedBy: 'Mistral (démo)' });
const HIST_PATIENTS: [string, string, 'M' | 'F', string][] = [
  ['ROCHE', 'Philippe', 'M', '1950-02-14'], ['GAILLARD', 'Monique', 'F', '1943-07-30'], ['NOEL', 'Bernard', 'M', '1961-10-05'], ['CARON', 'Isabelle', 'F', '1975-01-22'],
  ['LEMOINE', 'Gérard', 'M', '1939-12-11'], ['BRUNET', 'Chantal', 'F', '1956-05-17'], ['FAURE', 'Thierry', 'M', '1968-03-09'], ['MEUNIER', 'Odile', 'F', '1947-09-28'],
  ['BARBIER', 'Kevin', 'M', '1996-06-03'], ['ROUX', 'Manon', 'F', '2003-11-19'], ['GIRAUD', 'André', 'M', '1958-08-25'], ['DUPUIS', 'Sylvie', 'F', '1971-04-12'],
];
const PROCEDURES = ['Prothèse totale de hanche', 'Prothèse totale de genou', 'Ostéosynthèse de poignet', 'Arthroscopie de genou', 'Cure de hernie inguinale', 'Cholécystectomie', 'Canal carpien', 'Ablation de matériel'];

async function seedPhase2(ids: Record<string, string>, enc: Record<string, { id: string; patientId: string }>) {
  const u = (x: string) => get<{ id: string; display_name: string; role: string; unit: string | null; rpps: string | null }>('SELECT id, display_name, role, unit, rpps FROM users WHERE username = ?', x)!;
  const drMed = u('dr.med'), drChir = u('dr.chir'), drUrg = u('dr.urg'), social = u('social'), dim = u('dim'), secr = u('secr.chir'), anest = u('dr.anest');
  const author = (x: { id: string; display_name: string; rpps: string | null }) => ({ id: x.id, name: x.display_name, rpps: x.rpps });
  const pool = HIST_PATIENTS.map(([n, g, s, b]) => createPatient({ birthName: n, givenNames: g, sex: s, birthDate: b, gp: { name: 'Dr Claire Fournier', mssante: 'claire.fournier@demo.mssante.fr' } }, SYS, 'carte_vitale'));

  /* Past stays (last 4 weeks): letters on time, late or missing; coded or not; invoices. */
  const stays: { unit: string; reason: string; dx: string; days: number; los: number; letter: 'same' | 'late' | 'none'; hour: number; coded?: boolean }[] = [
    { unit: 'MED', reason: 'Pneumopathie', dx: 'Pneumopathie communautaire', days: 24, los: 5, letter: 'same', hour: 11, coded: true },
    { unit: 'CARDIO', reason: 'Insuffisance cardiaque', dx: 'Insuffisance cardiaque décompensée', days: 20, los: 6, letter: 'late', hour: 15, coded: true },
    { unit: 'MED', reason: 'Chute à domicile', dx: 'Chute mécanique, contusions', days: 16, los: 4, letter: 'same', hour: 10, coded: true },
    { unit: 'CHIR', reason: 'Coxarthrose droite', dx: 'Coxarthrose primaire droite', days: 13, los: 4, letter: 'same', hour: 14 },
    { unit: 'MED', reason: 'Exacerbation de BPCO', dx: 'BPCO avec exacerbation', days: 9, los: 5, letter: 'none', hour: 16 },
    { unit: 'CARDIO', reason: 'Fibrillation atriale', dx: 'Fibrillation atriale rapide', days: 6, los: 3, letter: 'same', hour: 11 },
    { unit: 'MED', reason: 'Pyélonéphrite', dx: 'Pyélonéphrite aiguë', days: 4, los: 3, letter: 'late', hour: 17 },
  ];
  const past: { encId: string; patientId: string; dischargedAt: string }[] = [];
  for (const [i, s] of stays.entries()) {
    const p = pool[i];
    const e = createEncounter(p.id, 'hospitalisation', s.unit, { reason: s.reason }, SYS);
    const doctor = s.unit === 'CHIR' ? drChir : s.unit === 'CARDIO' ? u('dr.cardio') : drMed;
    const arrival = ago(s.days * 24);
    const outDay = parisDay(new Date(Date.now() - (s.days - s.los) * 86_400_000));
    const out = parisISO(outDay, s.hour, 20);
    clin(p.id, e.id, 'diagnostic', { label: s.dx }, { id: doctor.id, role: 'Médecin' }, s.days * 24 - 2);
    clin(p.id, e.id, 'note', { title: 'Observation', text: `${s.reason}. Prise en charge sans complication.` }, { id: doctor.id, role: 'Médecin' }, s.days * 24 - 3);
    planDischarge(e.id, { destination: 'domicile', plannedAt: out, followUp: 'Consultation de contrôle à un mois.' }, SYS);
    discharge(e.id, SYS);
    run('UPDATE encounters SET arrival_at = ?, discharged_at = ? WHERE id = ?', arrival, out, e.id);
    run("UPDATE movements SET at = CASE kind WHEN 'admission' THEN ? ELSE ? END WHERE encounter_id = ?", arrival, out, e.id);
    if (s.letter !== 'none') {
      const d = generateDocument('lettre_liaison', p.id, e.id, author(doctor), { synthesis: SYNTH(`Séjour pour ${s.reason.toLowerCase()}, évolution favorable.`) });
      validateDocument(d, author(doctor));
      const at = s.letter === 'same' ? out : new Date(Date.parse(out) + 3 * 86_400_000).toISOString();
      run('UPDATE documents SET created_at = ?, validated_at = ?, status = ? WHERE id = ?', out, at, 'envoye', d);
    }
    if (s.unit === 'CHIR') {
      const c = requestCase({ patientId: p.id, encounterId: e.id, procedure: 'Prothèse totale de hanche', side: 'droit', durationMin: 120, material: [{ label: 'Ancillaire de prothèse (prêt)', loaned: true }] }, drChir);
      const opDay = parisDay(new Date(Date.parse(arrival) + 86_400_000));
      run("UPDATE theatre_cases SET status = 'realisee', room = 'Salle 1', planned_day = ?, planned_start = ?, in_room_at = ?, incision_at = ?, end_at = ?, out_room_at = ?, created_at = ? WHERE id = ?",
        opDay, parisISO(opDay, 8, 30), parisISO(opDay, 8, 35), parisISO(opDay, 9, 5), parisISO(opDay, 10, 50), parisISO(opDay, 11, 10), arrival, c);
      // Operative report never signed: the stay cannot be coded (Le Havre "CRO absent").
    }
    if (s.coded) {
      const dxItem = get<{ id: string }>("SELECT id FROM clinical_items WHERE encounter_id = ? AND kind = 'diagnostic'", e.id)!;
      const code = { MED: s.reason.startsWith('Pneumo') ? 'J18.9' : 'W19', CARDIO: 'I50.9' }[s.unit as 'MED' | 'CARDIO'] ?? 'J18.9';
      run('INSERT INTO coding(encounter_id, status, data_enc, coded_by, coded_at) VALUES (?,?,?,?,?)', e.id, 'code',
        sealJson({ dp: { code, label: s.dx, sources: [dxItem.id] }, das: [], acts: [] }, `coding|${e.id}|data`), dim.id, new Date(Date.parse(out) + 5 * 86_400_000).toISOString());
    }
    past.push({ encId: e.id, patientId: p.id, dischargedAt: out });
  }

  /* Invoices of the last month: rejection causes and billing delays (fictitious). */
  const causes = ['droits', 'droits', 'identite', 'complementaire', 'codage', 'droits', 'doublon'];
  for (let i = 0; i < 36; i++) {
    const dischargedAt = ago((i % 28) * 24 + 30);
    const delay = 6 + ((i * 7) % 31);
    const issued = Date.parse(dischargedAt) + delay * 86_400_000 < Date.now() ? new Date(Date.parse(dischargedAt) + delay * 86_400_000).toISOString() : null;
    const rejected = issued && i % 6 === 0;
    run('INSERT INTO invoices(id, encounter_id, kind, amount, status, reject_cause, discharged_at, issued_at, settled_at) VALUES (?,?,?,?,?,?,?,?,?)', crypto.randomUUID(), past[i % past.length]?.encId ?? null,
      i % 3 === 0 ? 'urgences' : 'sejour', i % 3 === 0 ? 19.61 : 1800 + i * 37, !issued ? 'a_emettre' : rejected ? 'rejetee' : 'emise', rejected ? causes[i % causes.length] : null, dischargedAt, issued, null);
  }

  /* Past ED visits with their RPU (exploitability indicator). */
  for (const [i, [reason, motif, dp, ccmu]] of ([['Entorse de cheville en courant', 'S93.4', 'S93.4', '2'], ['Malaise au travail', 'R55', 'R55', '2'], ['Douleur abdominale', 'R10.4', null, '2'], ['Céphalées intenses', null, null, null]] as const).entries()) {
    const p = pool[8 + i];
    const e = createEncounter(p.id, 'urgence', 'URG', { reason, arrivalMode: 'Moyens personnels' }, SYS);
    triage(e.id, { level: i === 2 ? '3B' : '4' }, 'Thomas Durand');
    planDischarge(e.id, { destination: 'domicile', plannedAt: ago(30 + i * 20) }, SYS);
    discharge(e.id, SYS);
    run('UPDATE encounters SET arrival_at = ?, discharged_at = ? WHERE id = ?', ago(34 + i * 20), ago(30 + i * 20), e.id);
    run("UPDATE movements SET at = CASE kind WHEN 'admission' THEN ? ELSE ? END WHERE encounter_id = ?", ago(34 + i * 20), ago(30 + i * 20), e.id);
    if (motif) {
      saveRpu(e.id, { motif, ccmu: ccmu ?? undefined, dp: dp ?? undefined }, drUrg);
      if (dp) run("UPDATE rpu SET status = 'transmis', validated_by = ?, validated_at = ?, transmitted_at = ? WHERE encounter_id = ?", dim.id, ago(20), ago(19), e.id);
    }
  }
  // Current ED visit: reason coded from the desk text, diagnosis entered, CCMU still to rate by the doctor.
  saveRpu(enc.e4.id, { motif: 'N23', dp: 'N20.1' }, drUrg);
  clin(enc.e4.patientId, enc.e4.id, 'diagnostic', { label: 'Colique néphrétique droite sur calcul urétéral de 4 mm' }, { id: drUrg.id, role: 'Médecin' }, 2);

  /* Orientation: Mr Dubois to rehabilitation, sent to three SMR two days ago. */
  const o = createOrientation(enc.e1.id, 'smr', social);
  updatePart(o, 'medical', { autonomy: 'Marche avec aide technique sur 20 m, transferts seuls, toilette avec aide partielle.', careNeeds: 'Réentraînement à l\'effort, kinésithérapie respiratoire, surveillance glycémique.', goals: 'Retour à domicile avec son épouse.' }, drMed);
  signPart(o, 'medical', drMed);
  updatePart(o, 'social', { living: 'Vit en maison de plain-pied avec son épouse (75 ans).', entourage: 'Épouse présente, fils à Lyon.', currentHelp: 'Aucune aide en place.', protection: 'Aucune', financial: 'Retraité, mutuelle.', wishes: 'Souhaite un SMR proche de Lyon.', consent: true }, social);
  signPart(o, 'social', social);
  sendOrientation(o, [ORI_DIR.smr[0], ORI_DIR.smr[1], ORI_DIR.smr[2]], drMed);
  run('UPDATE orientation_requests SET sent_at = ?, created_at = ? WHERE id = ?', ago(80), ago(81), o);
  run('UPDATE orientation_targets SET sent_at = ? WHERE request_id = ?', ago(80), o);
  const tg = (est: string) => get<{ id: string }>('SELECT id FROM orientation_targets WHERE request_id = ? AND establishment = ?', o, est)!.id;
  answerTarget(tg(ORI_DIR.smr[1]), 'refus', { reason: 'Pas de place avant 3 semaines' }, 'simulation');
  answerTarget(tg(ORI_DIR.smr[0]), 'accord', { proposedDate: day(1) }, 'simulation');
  run("UPDATE orientation_targets SET answered_at = ? WHERE request_id = ? AND status != 'envoyee'", ago(20), o);

  /* Home discharge being organised for Mr Bernard (88, fall). */
  updateChecklistItem(enc.e2.id, 'aide_domicile', { status: 'a_faire', note: 'Évaluation APA à demander au conseil départemental' }, social);
  updateChecklistItem(enc.e2.id, 'ssiad', { status: 'demande', contact: 'SSIAD Bordeaux Centre (démo)', date: day(3) }, social);
  updateChecklistItem(enc.e2.id, 'teleassistance', { status: 'confirme', contact: 'Présence Verte (démo)' }, social);
  updateChecklistItem(enc.e2.id, 'materiel', { status: 'a_faire', note: 'Lit médicalisé et barres d\'appui' }, social);

  /* Transport: Mr Dubois's VSL ordered this morning; a month of completed transports. */
  const tdoc = get<{ id: string }>("SELECT id FROM documents WHERE encounter_id = ? AND template = 'transport'", enc.e1.id);
  if (tdoc) { validateDocument(tdoc.id, author(drMed)); run("UPDATE tasks SET status = 'fait', done_at = ?, done_by = ? WHERE kind = 'transport' AND ref = ?", now(), drMed.id, tdoc.id); }
  const t1 = prescribeTransport(enc.e1.id, { mode: 'vsl', reason: 'Transfert vers SMR, fatigabilité à l\'effort', wantedAt: ahead(26) }, drMed);
  orderTransport(t1, secr);
  run('UPDATE transport_orders SET prescribed_at = ?, ordered_at = ? WHERE id = ?', ago(3), ago(2.5), t1);
  for (const [i, pst] of past.entries()) {
    const id = crypto.randomUUID();
    const ready = pst.dischargedAt;
    const late = [5, 40, 12, 95, 20, 65, 8][i % 7];
    run(`INSERT INTO transport_orders(id, encounter_id, patient_id, mode, data_enc, prescriber_id, prescriber_name, prescriber_rpps, prescribed_at, wanted_at, status, carrier, ordered_at, accepted_at, promised_at, ready_at, pickup_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, pst.encId, pst.patientId, i % 3 ? 'vsl' : 'ambulance', sealJson({ seated: true, reason: 'Retour à domicile', destination: 'Domicile', origin: 'CH' }, `transport_orders|${id}|data`),
      drMed.id, drMed.display_name, drMed.rpps, new Date(Date.parse(ready) - 20 * 3_600_000).toISOString(), ready, 'pris_en_charge', TRANSPORT_CARRIERS[i % 3].name,
      new Date(Date.parse(ready) - 18 * 3_600_000).toISOString(), new Date(Date.parse(ready) - (18 - 0.3 - (i % 4) * 0.4) * 3_600_000).toISOString(), ready, ready, new Date(Date.parse(ready) + late * 60000).toISOString());
  }

  /* Theatre: four weeks of sessions with timestamps (indicators), and the coming programme. */
  const ops = [95, 60, 120, 45, 75, 30, 90];
  let k = 0;
  for (let back = 28; back >= 1; back--) {
    const dday = parisDay(new Date(Date.now() - back * 86_400_000));
    if ([0, 6].includes(new Date(`${dday}T12:00:00Z`).getUTCDay())) continue;
    for (const [ri, room] of TH_ROOMS.entries()) {
      if (ri === 2 && back % 3 === 0) continue; // room 3 not opened every day (staff)
      run('INSERT INTO theatre_sessions(id, room, day, start_at, end_at) VALUES (?,?,?,?,?)', crypto.randomUUID(), room, dday, parisISO(dday, 8), parisISO(dday, 18));
      let t = Date.parse(parisISO(dday, 8)) + ((back + ri) % 4 === 0 ? 28 : 6) * 60000; // a late start one session in four
      const n = (back + ri) % 8 === 0 ? 5 : (back + ri) % 5 === 0 ? 3 : 4;
      for (let j = 0; j < n; j++, k++) {
        const dur = ops[k % ops.length];
        const p = pool[k % pool.length];
        const id = crypto.randomUUID();
        const inRoom = new Date(t).toISOString(), out = new Date(t + (dur + 35) * 60000).toISOString();
        run(`INSERT INTO theatre_cases(id, patient_id, data_enc, duration_min, surgeon_id, status, room, planned_day, planned_start, created_at, created_by, in_room_at, incision_at, end_at, out_room_at, report_signed_at, anaesth_validated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, p.id, sealJson({ procedure: PROCEDURES[k % PROCEDURES.length], side: 'droit', material: [], anticoag: null, waitingFor: '', notes: '' }, `theatre_cases|${id}|data`),
          dur, drChir.id, 'realisee', room, dday, inRoom, new Date(t - 10 * 86_400_000).toISOString(), drChir.id, inRoom, new Date(t + 20 * 60000).toISOString(), new Date(t + (dur + 20) * 60000).toISOString(), out, out, new Date(t - 5 * 86_400_000).toISOString());
        t += (dur + 35 + 25) * 60000;
      }
    }
  }
  for (const [ri, reason, back] of [[0, 'materiel', 9], [1, 'traitement', 15], [2, 'patient', 20], [0, 'personnel', 23]] as const) {
    const c = requestCase({ patientId: pool[ri + 4].id, procedure: PROCEDURES[ri + 1], side: 'gauche', durationMin: 60 }, drChir);
    run("UPDATE theatre_cases SET status = 'reprogrammee', cancel_reason = ?, cancelled_at = ?, planned_day = ?, room = ? WHERE id = ?", reason, ago(back * 24), parisDay(new Date(Date.now() - back * 86_400_000)), TH_ROOMS[ri], c);
  }

  // Today's list in room 1: a carpal tunnel done this morning, a hernia this afternoon.
  const today = parisDay();
  const c1 = requestCase({ patientId: pool[6].id, procedure: 'Libération du nerf médian au canal carpien', side: 'droit', durationMin: 30, ambulatory: true }, drChir);
  programCase(c1, { room: 'Salle 1', day: today, start: '08:00' }, secr);
  validateAnaesthesia(c1, anest);
  const c2 = requestCase({ patientId: pool[7].id, procedure: 'Cure de hernie inguinale', side: 'gauche', durationMin: 60, ambulatory: true }, drChir);
  programCase(c2, { room: 'Salle 1', day: today, start: '14:00' }, secr);
  validateAnaesthesia(c2, anest);
  run("UPDATE patient_messages SET status = 'lu', sent_at = due_at, acknowledged_at = due_at WHERE case_id IN (?, ?)", c1, c2);
  if (Date.parse(parisISO(today, 9)) < Date.now()) {
    run("UPDATE theatre_cases SET status = 'realisee', in_room_at = ?, incision_at = ?, end_at = ?, out_room_at = ?, report_signed_at = ? WHERE id = ?",
      parisISO(today, 8, 4), parisISO(today, 8, 18), parisISO(today, 8, 41), parisISO(today, 8, 52), parisISO(today, 9, 10), c1);
  }

  // Past ED placements (decision → bed times) for the flow indicators.
  for (const [i, minutes] of [45, 90, 180, 240, 75, 600, 130, 960, 55, 310].entries()) {
    const id = crypto.randomUUID(), at = ago(30 + i * 50);
    run("INSERT INTO bed_requests(id, encounter_id, patient_id, destination, unit, requested_by, requested_at, status, closed_at) VALUES (?,?,?,?,?,?,?,?,?)",
      id, past[i % past.length].encId, past[i % past.length].patientId, 'pneumopathie', ['MED', 'CARDIO', 'CHIR'][i % 3], drUrg.id, at, 'installee', new Date(Date.parse(at) + minutes * 60000).toISOString());
  }
  // Past opinions, answered in writing by the specialist (except one, given by phone).
  for (const [i, minutes] of [35, 80, 52, 140].entries()) {
    const id = crypto.randomUUID(), at = ago(40 + i * 60);
    run("INSERT INTO opinion_requests(id, encounter_id, patient_id, unit, urgency, question_enc, requested_by, requested_at, status, answered_by, answered_at, answer_enc) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
      id, past[i].encId, past[i].patientId, 'CARDIO', 'urgent', sealJson({ text: 'Avis sur la conduite à tenir.' }, `opinion_requests|${id}|question`), drUrg.id, at, 'repondu', u('dr.cardio').id,
      new Date(Date.parse(at) + minutes * 60000).toISOString(), i === 3 ? null : sealJson({ text: 'Avis rédigé dans le dossier.' }, `opinion_requests|${id}|answer`));
  }

  // A current orthopaedic inpatient operated tomorrow, and a hip replacement in four days.
  const leroux = createPatient({ birthName: 'LEROUX', givenNames: 'Annie', sex: 'F', birthDate: '1962-03-08', phone: '06 22 33 44 55', gp: { name: 'Dr Claire Fournier', mssante: 'claire.fournier@demo.mssante.fr' } }, SYS, 'carte_vitale');
  const e10 = createEncounter(leroux.id, 'hospitalisation', 'CHIR', { reason: 'Fracture du poignet gauche (chute)' }, SYS);
  backdate(e10.id, 20);
  assignBed(e10.id, 'CHIR-B1A', SYS);
  clin(leroux.id, e10.id, 'diagnostic', { label: 'Fracture de l\'extrémité distale du radius gauche' }, { id: drChir.id, role: 'Médecin' }, 19);
  const tomorrow = day(1);
  const cw = requestCase({ patientId: leroux.id, encounterId: e10.id, procedure: 'Ostéosynthèse de l\'extrémité distale du radius par plaque', side: 'gauche', durationMin: 75, material: [{ label: 'Plaque radius distal (stock)', loaned: false }] }, drChir);
  programCase(cw, { room: 'Salle 2', day: tomorrow, start: '10:00' }, secr);
  validateAnaesthesia(cw, anest);

  const robin = createPatient({ birthName: 'ROBIN', givenNames: 'Michel', sex: 'M', birthDate: '1955-06-21', phone: '06 77 88 99 00', address: { line: '7 rue des Écoles', postalCode: '75005', city: 'Paris' } }, SYS, 'carte_vitale');
  const ch = requestCase({ patientId: robin.id, procedure: 'Prothèse totale de hanche', side: 'droit', durationMin: 120, material: [{ label: 'Ancillaire de pose (prêt fournisseur)', loaned: true }, { label: 'Implants cotyle et tige', loaned: true }],
    anticoag: { drug: 'Apixaban', stopDaysBefore: 2, instruction: `dernière prise le ${new Date(Date.now() + 1 * 86_400_000).toLocaleDateString('fr-FR')} au soir` } }, drChir);
  programCase(ch, { room: 'Salle 1', day: day(4), start: '08:30' }, secr);
  // Request waiting for a result: cannot be programmed until the MRI is read.
  const hold = requestCase({ patientId: pool[2].id, procedure: 'Arthroscopie de genou (méniscectomie)', side: 'droit', durationMin: 45, ambulatory: true }, drChir);
  setHold(hold, 'IRM du genou droit (compte rendu attendu)');
  // Cancelled three days ago for a missing device and never reprogrammed: the agent will raise it.
  const lost = requestCase({ patientId: pool[5].id, procedure: 'Prothèse totale de genou', side: 'gauche', durationMin: 110, material: [{ label: 'Implant genou taille 4 (prêt)', loaned: true }] }, drChir);
  programCase(lost, { room: 'Salle 3', day: day(-3), start: '09:00' }, secr);
  cancelCase(lost, 'materiel', secr);
  run("UPDATE theatre_cases SET cancelled_at = ? WHERE id = ?", ago(72), lost);
  run("UPDATE patient_messages SET status = 'annule' WHERE case_id = ?", lost);
  void ids;
}

/* ---------------- Phase 3 demo data ---------------- */

async function seedPhase3(enc: Record<string, { id: string; patientId: string }>) {
  const u = (x: string) => get<{ id: string; display_name: string; role: string; unit: string | null; rpps: string | null }>('SELECT id, display_name, role, unit, rpps FROM users WHERE username = ?', x)!;
  const drUrg = u('dr.urg'), drCardio = u('dr.cardio'), drMed = u('dr.med'), radio = u('dr.radio'), pharma = u('pharma'), sf = u('sf'), cadre = u('cadre.med');
  const as = (x: { id: string }, role: string) => ({ id: x.id, role });

  /* Imaging: CT angiography for the chest pain, waiting for the radiologist; the UHCD head CT reported. */
  requestImaging(enc.e5.id, { situation: 'aorte', modality: 'TDM', urgency: 'urgente', question: 'Douleur thoracique constrictive, asymétrie tensionnelle ? Éliminer une dissection aortique avant anticoagulation.', pregnancy: 'non' }, drUrg);
  run('UPDATE imaging_requests SET requested_at = ? WHERE encounter_id = ?', ago(0.4), enc.e5.id);
  const tc = requestImaging(enc.e7.id, { situation: 'tc', modality: 'TDM', urgency: 'urgente', question: 'Chute de sa hauteur sous anticoagulant, recherche d\'hémorragie intracrânienne.' }, drUrg);
  decideImaging(tc, { accept: true, protocol: 'TDM cérébrale sans injection', telerad: true }, radio);
  reportImaging(tc, { report: 'Pas d\'hémorragie intra ou extra-axiale. Pas de fracture.', conclusion: 'Pas de lésion traumatique intracrânienne.' }, radio);
  run('UPDATE imaging_requests SET requested_at = ?, decided_at = ?, telerad_sent_at = ?, done_at = ?, report_at = ?, seen_at = ? WHERE id = ?', ago(13.5), ago(13.3), ago(13.3), ago(12.9), ago(12.6), ago(12.2), tc);
  run("UPDATE tasks SET status = 'fait' WHERE kind = 'imagerie_cr' AND ref = ?", tc);
  run("UPDATE clinical_items SET created_at = ? WHERE encounter_id = ? AND kind = 'resultat'", ago(12.6), enc.e7.id);

  /* Blood products: anaemia in cardiology, two red-cell units delivered, waiting for the ward. */
  clin(enc.e8.patientId, enc.e8.id, 'resultat', { label: 'Hémoglobine', value: '7,1 g/dL' }, as(drCardio, 'Médecin'), 22);
  clin(enc.e8.patientId, enc.e8.id, 'resultat', { label: 'Groupe ABO-RH1 (1re détermination)', value: 'A RH1' }, as(drCardio, 'Médecin'), 21);
  clin(enc.e8.patientId, enc.e8.id, 'resultat', { label: 'Groupe ABO-RH1 (2e détermination)', value: 'A RH1' }, as(drCardio, 'Médecin'), 20);
  clin(enc.e8.patientId, enc.e8.id, 'resultat', { label: 'RAI (recherche d\'agglutinines irrégulières)', value: 'Négative' }, as(drCardio, 'Médecin'), 20);
  updatePatient(enc.e8.patientId, { idDocument: { type: 'CNI', checkedBy: 'Isabelle Leroy', checkedAt: now() } }, SYS, 'piece_identite');
  const bo = orderBlood(enc.e8.id, { products: [{ type: 'CGR', qty: 2 }], indication: 'Anémie à 7,1 g/dL mal tolérée chez un insuffisant cardiaque', urgency: 'P' }, drCardio);
  deliverBlood(bo.id, drCardio);
  run('UPDATE blood_orders SET prescribed_at = ?, sent_at = ?, delivered_at = ? WHERE id = ?', ago(2), ago(2), ago(0.3), bo.id);

  /* Medication reconciliation for Mr Bernard (88): sources loaded, lines confirmed, discrepancies for the doctor. */
  for (const [name, dose] of [['Amlodipine 5 mg', '1 cp le matin'], ['Paracétamol 1 g', '1 g 3 fois par jour'], ['Enoxaparine 4000 UI', '1 injection sous-cutanée par jour']]) {
    clin(enc.e2.patientId, enc.e2.id, 'traitement', { name, dose, context: 'sejour' }, as(drMed, 'Médecin'), 28);
  }
  const rc = startReconciliation(enc.e2.id, 'entree', pharma);
  updateBmo(rc, { confirm: ['amlodipine', 'apixaban', 'zolpidem', 'paracetamol', 'furosemide'] }, pharma);
  run('UPDATE med_reconciliations SET started_at = ? WHERE id = ?', ago(6), rc);

  /* Rosters: medicine ward, four weeks around today; badges for past days; one rule broken; one absence today. */
  const names: [string, string, number][] = [['Julien Fabre', 'IDE', 1], ['Aïcha Benali', 'IDE', 1], ['Romain Pichon', 'IDE', 1], ['Céline Marchetti', 'IDE', 1], ['Hugo Lambert', 'IDE', 1], ['Nadia Rousset', 'IDE', 1], ['Pauline Vidal', 'IDE', 0.8], ['Marc Olivier', 'IDE', 1],
    ['Fatou Diallo', 'AS', 1], ['Jérôme Caron', 'AS', 1], ['Sandra Lopes', 'AS', 1], ['Kevin Morel', 'AS', 1], ['Dr Karim Haddad', 'PH', 1], ['Dr Élise Roy', 'PH', 1]];
  const pattern = ['J', 'J', 'R', 'R', 'J', 'J', 'R', 'R', 'J', 'J', 'R', 'R', 'J', 'R'];
  const asPattern = ['M', 'M', 'M', 'R', 'R', 'S', 'S', 'S', 'R', 'R'];
  let mon = parisDay(); while (weekday(mon) !== 1) mon = addDays(mon, -1);
  const start = addDays(mon, -7), today = parisDay();
  const staffIds: Record<string, string> = {};
  for (const [i, [name, grade, quota]] of names.entries()) {
    const id = crypto.randomUUID(); staffIds[name] = id;
    run('INSERT INTO staff(id, name, grade, unit, quota, user_id) VALUES (?,?,?,?,?,?)', id, name, grade, 'MED', quota, name === 'Julien Fabre' ? u('ide.med').id : name === 'Dr Karim Haddad' ? drMed.id : null);
    for (let d = 0; d < 28; d++) {
      const day = addDays(start, d);
      const code = grade === 'PH' ? (weekday(day) === 0 || weekday(day) === 6 ? (i === 12 && weekday(day) === 6 ? 'N' : 'R') : 'JM') : grade === 'AS' ? asPattern[(d + i * 3) % asPattern.length] : pattern[(d + i * 2) % pattern.length];
      run('INSERT INTO shifts(id, staff_id, day, code, source) VALUES (?,?,?,?,?)', crypto.randomUUID(), id, day, code, 'cycle');
      const c = ROSTER_CODES[code];
      if (c.work && c.start && c.end && day < today) {
        const late = (d * 7 + i * 13) % 35;
        run('INSERT INTO time_events(staff_id, at, kind) VALUES (?,?,?)', id, parisISO(day, c.start[0], c.start[1] - 5), 'entree');
        const endDay = c.end[0] < c.start[0] ? addDays(day, 1) : day;
        run('INSERT INTO time_events(staff_id, at, kind) VALUES (?,?,?)', id, parisISO(endDay, c.end[0], c.end[1] + late), 'sortie');
      }
    }
  }
  // A "soir puis matin" swap that breaks the 12 h daily rest, to show the rules engine.
  const cm = staffIds['Céline Marchetti'];
  const codeOn = (dd: string) => get<{ code: string }>('SELECT code FROM shifts WHERE staff_id = ? AND day = ?', cm, dd)?.code;
  for (let k = 2; k < 12; k++) if (codeOn(addDays(today, k)) === 'J' && codeOn(addDays(today, k + 1)) === 'J') { setShift(cm, addDays(today, k), 'S', 'echange'); setShift(cm, addDays(today, k + 1), 'M', 'echange'); break; }
  for (const [name, unit] of [['Inès Garnier', 'POOL'], ['Thomas Bertin', 'POOL'], ['Claire Joubert', 'VACATAIRES'], ['Samir Haddou', 'VACATAIRES']] as const) {
    const id = crypto.randomUUID();
    run('INSERT INTO staff(id, name, grade, unit, quota) VALUES (?,?,?,?,?)', id, name, 'IDE', unit, 1);
    for (let d = 0; d < 28; d++) run('INSERT INTO shifts(id, staff_id, day, code, source) VALUES (?,?,?,?,?)', crypto.randomUUID(), id, addDays(start, d), unit === 'POOL' && d % 3 === 0 ? 'J' : 'R', 'cycle');
  }
  const absent = names.filter(([, g]) => g === 'IDE').map(([n]) => n).find((n) => get<{ code: string }>('SELECT code FROM shifts WHERE staff_id = ? AND day = ?', staffIds[n], addDays(today, 1))?.code === 'J');
  if (absent) openReplacement({ staffId: staffIds[absent], day: addDays(today, 1), reason: 'maladie' }, cadre);

  /* Oncology: colon tumour found during an anaemia work-up; RCP file pre-filled, incomplete. */
  const moulin = createPatient({ birthName: 'MOULIN', givenNames: 'Danielle', sex: 'F', birthDate: '1959-10-04', phone: '06 44 55 66 77', gp: { name: 'Dr Claire Fournier', mssante: 'claire.fournier@demo.mssante.fr' } }, SYS, 'carte_vitale');
  const em = createEncounter(moulin.id, 'hospitalisation', 'MED', { reason: 'Bilan d\'anémie ferriprive' }, SYS);
  backdate(em.id, 70); assignBed(em.id, 'MED-B4B', SYS);
  clin(moulin.id, em.id, 'diagnostic', { label: 'Anémie ferriprive' }, as(drMed, 'Médecin'), 69);
  clin(moulin.id, em.id, 'resultat', { label: 'Coloscopie', value: 'Lésion bourgeonnante du sigmoïde à 25 cm de la marge anale, biopsiée' }, as(drMed, 'Médecin'), 48);
  clin(moulin.id, em.id, 'resultat', { label: 'Anatomopathologie (biopsie colique)', value: 'Adénocarcinome lieberkühnien bien différencié' }, as(drMed, 'Médecin'), 20);
  clin(moulin.id, em.id, 'resultat', { label: 'Scanner thoraco-abdomino-pelvien', value: 'Épaississement sigmoïdien, pas de lésion secondaire hépatique ni pulmonaire' }, as(drMed, 'Médecin'), 18);
  const rf = createRcp(moulin.id, em.id, 'digestif', drMed);
  updateRcp(rf, { history: 'Hypertension artérielle traitée ; pas d\'antécédent chirurgical abdominal.' });
  setForecastDate(em.id, day(2), drMed.id);

  /* Maternity: a birth yesterday (screening due from 48 h), a mother in labour. */
  const legrand = createPatient({ birthName: 'LEGRAND', givenNames: 'Camille', sex: 'F', birthDate: '1995-02-17', phone: '06 12 12 12 12', address: { line: '15 rue Saint-Maur', postalCode: '75011', city: 'Paris' } }, SYS, 'carte_vitale');
  const el = createEncounter(legrand.id, 'hospitalisation', 'MAT', { reason: 'Accouchement à terme' }, SYS);
  backdate(el.id, 34); assignBed(el.id, 'MAT-B1', SYS);
  const b = declareBirth(el.id, { bornAt: ago(30), sex: 'F', weightG: 3280, lengthCm: 49, headCm: 34, termWeeks: 39, termDays: 4, delivery: 'voie_basse', apgar1: 9, apgar5: 10, childBirthName: 'LEGRAND', childGivenNames: 'Jade', rank: 1, declarantName: sf.display_name }, sf);
  run('UPDATE births SET declared_at = ? WHERE id = ?', ago(29), b.id);
  const tessier = createPatient({ birthName: 'TESSIER', givenNames: 'Inès', sex: 'F', birthDate: '1991-08-30', phone: '06 34 34 34 34' }, SYS, 'carte_vitale');
  const et = createEncounter(tessier.id, 'hospitalisation', 'MAT', { reason: 'Travail spontané à 40 SA' }, SYS);
  backdate(et.id, 3); assignBed(et.id, 'MAT-B3', SYS);

  /* A serious adverse event being declared: fall in the short-stay unit, validated by the clinician. */
  clin(enc.e7.patientId, enc.e7.id, 'note', { title: 'Événement', text: 'Chute dans la chambre lors d\'un lever seul, douleur de hanche droite.' }, as(drUrg, 'Médecin'), 2);
  const eg = await draftEigs(enc.e7.id, { nature: 'chute', consequence: 'deficit', occurredAt: ago(2), immediateMeasures: 'Radiographie : fracture du col fémoral droit, avis orthopédique, information de la famille.' }, drUrg);
  validateEigs(eg, drUrg);
}

/** Bump when the demo data changes: running deployments then reset to the new demo data. */
export const SEED_VERSION = 5;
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
