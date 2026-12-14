import crypto from 'node:crypto';
import { all, get, nextCounter, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { createEncounter, getEncounter } from './encounters.ts';
import { createPatient, displayName, getPatient } from './identity.ts';
import { createTask } from './tasks.ts';
import { sendExternal } from './national.ts';
import { esc, fmtD, fmtDT, identityBlock, storeDocument } from './documents.ts';
import { config } from '../config.ts';
import { addDays, parisDay, parisISO } from './time.ts';

/**
 * Birth data captured once.
 * Real process (2.11): around one birth the same facts (mother's identity, time, sex, weight, term,
 * delivery mode) are written on at least six supports — obstetric record, delivery certificate and birth
 * declaration to the town hall (within 5 days), CS8 health certificate posted to the PMI, child health
 * booklet, neonatal screening card posted to the regional centre, PMSI coding for mother and baby.
 * Evidence: only 76 % of children had a CS8 (2017); the Gironde PMI re-keys returned certificates;
 * civil-registry bulletins are not reconciled with hospital data (> 10 % gap on early neonatal deaths).
 * Here the midwife enters the birth once; the child's identity, the delivery certificate, the birth
 * section of the CS8, the screening card and the PMSI data for mother and baby are produced from it, with
 * the legal deadlines (declaration within 5 days, screening sample from 48 h, ideally before 72 h).
 */
export const DELIVERY: Record<string, string> = { voie_basse: 'Voie basse spontanée', instrumentale: 'Voie basse instrumentale', cesarienne_programmee: 'Césarienne programmée', cesarienne_urgence: 'Césarienne en cours de travail' };
type Data = { bornAt: string; sex: 'M' | 'F'; weightG: number; lengthCm: number; headCm: number; termWeeks: number; termDays: number; delivery: string; apgar1: number; apgar5: number; childBirthName: string; childGivenNames: string; rank: number; declarantName: string };
type Row = { id: string; mother_id: string; encounter_id: string; child_id: string; data_enc: string; born_at: string; declared_by: string; declared_at: string; screening_at: string | null; town_hall_at: string | null };
type Actor = { id: string; display_name: string };
const aad = (id: string) => `births|${id}|data`;
const FIELDS_PER_SUPPORT = 7;

export function validate(x: Partial<Data>) {
  if (!x.bornAt || Number.isNaN(Date.parse(x.bornAt)) || Date.parse(x.bornAt) > Date.now() + 60_000) throw new Error('Date et heure de naissance invalides');
  if (!['M', 'F'].includes(x.sex ?? '')) throw new Error('Sexe de l\'enfant obligatoire');
  if (!(Number(x.weightG) >= 300 && Number(x.weightG) <= 6500)) throw new Error('Poids de naissance invalide (grammes)');
  if (!(Number(x.termWeeks) >= 22 && Number(x.termWeeks) <= 44)) throw new Error('Terme invalide (semaines d\'aménorrhée)');
  if (!DELIVERY[x.delivery ?? '']) throw new Error('Mode d\'accouchement obligatoire');
  for (const a of [x.apgar1, x.apgar5]) if (!(Number(a) >= 0 && Number(a) <= 10)) throw new Error('Score d\'Apgar entre 0 et 10');
  if (!x.childBirthName?.trim() || !x.childGivenNames?.trim()) throw new Error('Nom et prénom(s) déclarés par les parents obligatoires');
}

export function declareBirth(motherEncId: string, x: Data, user: Actor) {
  validate(x);
  const e = getEncounter(motherEncId);
  if (!e || e.status === 'sorti' || e.unit !== 'MAT') throw new Error('Séjour de maternité non actif');
  const mother = getPatient(e.patientId)!;
  const d: Data = { ...x, weightG: Number(x.weightG), lengthCm: Number(x.lengthCm) || 0, headCm: Number(x.headCm) || 0, termWeeks: Number(x.termWeeks), termDays: Number(x.termDays) || 0, apgar1: Number(x.apgar1), apgar5: Number(x.apgar5), rank: Number(x.rank) || 1,
    childBirthName: x.childBirthName.trim().toUpperCase(), childGivenNames: x.childGivenNames.trim(), declarantName: user.display_name };
  const bornAt = new Date(d.bornAt).toISOString();
  // The newborn's identity, created from the declaration (provisional until the INS is retrieved).
  const child = createPatient({ birthName: d.childBirthName, givenNames: d.childGivenNames, sex: d.sex, birthDate: parisDay(bornAt), address: mother.identity.address,
    trustedPerson: { name: displayName(mother.identity), relation: 'Mère', phone: mother.identity.phone ?? '' } }, user.id, 'declaration_naissance');
  const childEnc = createEncounter(child.id, 'hospitalisation', 'MAT', { reason: `Nouveau-né (${DELIVERY[d.delivery].toLowerCase()}, ${d.termWeeks} SA)` }, user.id);
  run('UPDATE encounters SET arrival_at = ? WHERE id = ?', bornAt, childEnc.id);
  const id = crypto.randomUUID();
  run('INSERT INTO births(id, mother_id, encounter_id, child_id, data_enc, born_at, declared_by, declared_at) VALUES (?,?,?,?,?,?,?,?)', id, mother.id, motherEncId, child.id, sealJson(d, aad(id)), bornAt, user.id, now());
  const author = { id: user.id, name: user.display_name };
  const childP = getPatient(child.id)!;
  const facts = `<table class="kv"><tr><th>Date et heure</th><td>${fmtDT(bornAt)}</td><th>Lieu</th><td>${esc(config.hospital.name)}</td></tr>
    <tr><th>Sexe</th><td>${d.sex === 'F' ? 'Féminin' : 'Masculin'}</td><th>Rang (naissance multiple)</th><td>${d.rank}</td></tr>
    <tr><th>Poids</th><td>${d.weightG} g</td><th>Taille / PC</th><td>${d.lengthCm || '—'} cm / ${d.headCm || '—'} cm</td></tr>
    <tr><th>Terme</th><td>${d.termWeeks} SA + ${d.termDays} j</td><th>Accouchement</th><td>${esc(DELIVERY[d.delivery])}</td></tr>
    <tr><th>Apgar</th><td colspan="3">${d.apgar1} à 1 min, ${d.apgar5} à 5 min</td></tr></table>`;
  const docs = {
    certificat: storeDocument({ patientId: mother.id, encounterId: motherEncId, template: 'certificat_accouchement', title: 'Certificat d\'accouchement (déclaration de naissance)', status: 'valide', author,
      inner: `<h2>Certificat d'accouchement</h2><p class="ref">À joindre à la déclaration de naissance auprès de l'officier d'état civil, dans les cinq jours qui suivent l'accouchement</p>
        <p>Je soussigné(e) ${esc(user.display_name)}, certifie que :</p>${identityBlock(mother, false)}<p>a mis au monde un enfant vivant :</p>
        <table class="kv"><tr><th>Nom déclaré</th><td>${esc(d.childBirthName)}</td><th>Prénom(s)</th><td>${esc(d.childGivenNames)}</td></tr></table>${facts}<p class="sig">${esc(user.display_name)}, le ${fmtD(now())}</p>` }),
    cs8: storeDocument({ patientId: child.id, encounterId: childEnc.id, template: 'cs8_naissance', title: 'Certificat de santé du 8e jour — volet naissance pré-rempli', status: 'valide', author,
      inner: `<h2>Certificat de santé du 8e jour (CS8)</h2><p class="ref">Volet « naissance » pré-rempli depuis la déclaration ; l'examen du 8e jour est complété par le médecin puis transmis au service de PMI</p>${identityBlock(childP, false)}${facts}` }),
    depistage: storeDocument({ patientId: child.id, encounterId: childEnc.id, template: 'carte_depistage', title: 'Carte de dépistage néonatal — pré-remplie', status: 'valide', author,
      inner: `<h2>Dépistage néonatal</h2><p class="ref">Prélèvement à partir de 48 h de vie et idéalement avant 72 h, soit entre le ${fmtDT(new Date(Date.parse(bornAt) + 48 * 3_600_000).toISOString())} et le ${fmtDT(new Date(Date.parse(bornAt) + 72 * 3_600_000).toISOString())}</p>
        ${identityBlock(childP, false)}<table class="kv"><tr><th>Mère</th><td>${esc(displayName(mother.identity))}</td><th>Maternité</th><td>${esc(config.hospital.name)} (FINESS ${esc(config.hospital.finess)})</td></tr>
        <tr><th>Poids</th><td>${d.weightG} g</td><th>Terme</th><td>${d.termWeeks} SA + ${d.termDays} j</td></tr></table><p>Date et heure du prélèvement : ____________ Préleveur : ____________</p>` }),
  };
  for (let i = 0; i < 5 * FIELDS_PER_SUPPORT; i++) nextCounter('fields_reused');
  sendExternal('etat_civil', `Avis de naissance transmis à la mairie (raccordement dématérialisé) — déclaration à finaliser par le parent avant le ${fmtD(parisISO(addDays(parisDay(bornAt), 5), 12))}`, 'Mairie du lieu de naissance', id);
  createTask({ kind: 'naissance_declaration', role: 'sage_femme', priority: 'haute', patientId: mother.id, encounterId: motherEncId, ref: id, by: user.id,
    title: `Déclaration de naissance de ${d.childGivenNames} ${d.childBirthName} avant le ${fmtD(parisISO(addDays(parisDay(bornAt), 5), 12))}`, detail: 'Vérifier que le parent a déclaré la naissance (certificat d\'accouchement remis).' });
  createTask({ kind: 'naissance_depistage', role: 'sage_femme', priority: 'normale', patientId: child.id, encounterId: childEnc.id, ref: `${id}:depistage`, by: user.id,
    title: `Dépistage néonatal de ${d.childGivenNames} ${d.childBirthName} entre ${fmtDT(new Date(Date.parse(bornAt) + 48 * 3_600_000).toISOString())} et ${fmtDT(new Date(Date.parse(bornAt) + 72 * 3_600_000).toISOString())}`, detail: 'Carte pré-remplie : ne compléter que l\'heure du prélèvement et le préleveur.' });
  return { id, childId: child.id, childEncounterId: childEnc.id, documents: docs };
}

export function markScreening(id: string, user: Actor) {
  const r = get<Row>('SELECT * FROM births WHERE id = ?', id);
  if (!r) throw new Error('Naissance introuvable');
  const h = (Date.now() - Date.parse(r.born_at)) / 3_600_000;
  if (h < 48) throw new Error(`Trop tôt : prélèvement à partir de 48 h de vie (${Math.floor(h)} h)`);
  run('UPDATE births SET screening_at = ? WHERE id = ?', now(), id);
  run("UPDATE tasks SET status = 'fait', done_at = ?, done_by = ? WHERE kind = 'naissance_depistage' AND ref = ?", now(), user.id, `${id}:depistage`);
  sendExternal('crdn', 'Carte de dépistage néonatal envoyée au centre régional (données d\'identification pré-remplies)', 'Centre régional de dépistage néonatal', id);
}

/** PMSI data for mother and baby, from the same declaration (the DIM codes; nothing is re-read). */
export function pmsiData(d: Data) {
  return {
    mere: { modeAccouchement: DELIVERY[d.delivery], ageGestationnel: d.termWeeks, dateAccouchement: parisDay(d.bornAt) },
    enfant: { poidsNaissance: d.weightG, ageGestationnel: d.termWeeks, rangNaissance: d.rank, modeEntree: 'naissance' },
  };
}

export function birthView(r: Row) {
  const d = openJson<Data>(r.data_enc, aad(r.id));
  const m = getPatient(r.mother_id);
  const ageH = Math.floor((Date.now() - Date.parse(r.born_at)) / 3_600_000);
  const declDue = parisISO(addDays(parisDay(r.born_at), 5), 23, 59);
  return {
    id: r.id, motherName: m ? displayName(m.identity) : '?', motherEncounterId: r.encounter_id, childId: r.child_id, childName: `${d.childBirthName} ${d.childGivenNames}`, ...d, bornAt: r.born_at, ageH,
    declarationDue: declDue, screening: { from: new Date(Date.parse(r.born_at) + 48 * 3_600_000).toISOString(), ideallyBefore: new Date(Date.parse(r.born_at) + 72 * 3_600_000).toISOString(), doneAt: r.screening_at },
    documents: all<{ id: string; title: string; template: string }>("SELECT id, title, template FROM documents WHERE (patient_id = ? AND template = 'certificat_accouchement') OR (patient_id = ? AND template IN ('cs8_naissance','carte_depistage')) ORDER BY created_at", r.mother_id, r.child_id),
    pmsi: pmsiData(d), fieldsReused: 5 * FIELDS_PER_SUPPORT,
  };
}
export const listBirths = () => all<Row>('SELECT * FROM births ORDER BY born_at DESC').map(birthView);
export const mothersInWard = () => all<{ id: string; patient_id: string; arrival_at: string }>("SELECT id, patient_id, arrival_at FROM encounters WHERE unit = 'MAT' AND status != 'sorti'")
  .filter((e) => !getPatient(e.patient_id)!.identity.trustedPerson || getPatient(e.patient_id)!.identity.trustedPerson?.relation !== 'Mère')
  .map((e) => ({ encounterId: e.id, name: displayName(getPatient(e.patient_id)!.identity), arrivalAt: e.arrival_at, births: (get<{ n: number }>('SELECT COUNT(*) AS n FROM births WHERE encounter_id = ?', e.id)?.n ?? 0) }));
