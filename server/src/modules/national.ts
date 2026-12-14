/**
 * National e-health services, SIMULATED for the proof of concept.
 * Each function mirrors the real service contract so that a production connector
 * (certified with the ANS / GIE SESAM-Vitale) can replace it without touching callers:
 *   - INSi téléservice (CNAM) : recherche / vérification de l'INS
 *   - Lecture carte Vitale / appli carte Vitale (ApCV)
 *   - CDRi : consultation des droits intégrée
 *   - MSSanté, DMP (Mon espace santé), ROR : sending is recorded in the outbox
 * All demo identities below are fictitious.
 */
import { makeNir } from './nir.ts';
import { now, run } from '../db.ts';

export const INS_OID_TEST_NIR = '1.2.250.1.213.1.4.10'; // OID INS-NIR de test (environnement de qualification)

type RefPerson = {
  birthName: string; givenNames: string; sex: 'M' | 'F'; birthDate: string; birthPlaceCode: string; nir: string;
  amo: { regime: string; caisse: string; rightsUntil: string; ald: boolean; css: boolean; ame: boolean };
  amc?: { name: string; number: string; contract: string; roc: boolean };
  address: { line: string; postalCode: string; city: string };
};

const P = (birthName: string, givenNames: string, sex: 'M' | 'F', birthDate: string, dept: string, commune: string, order: string, extra: Partial<RefPerson> = {}): RefPerson => ({
  birthName, givenNames, sex, birthDate, birthPlaceCode: dept + commune, nir: makeNir(sex, birthDate, dept, commune, order),
  amo: { regime: 'Régime général', caisse: 'CPAM Démoville (999)', rightsUntil: '2027-12-31', ald: false, css: false, ame: false },
  amc: { name: 'Mutuelle Démo Santé', number: '99999999', contract: 'Formule Hospi+', roc: true },
  address: { line: '12 rue des Tilleuls', postalCode: '75011', city: 'Paris' },
  ...extra,
});

const REGISTRY: RefPerson[] = [
  P('MARTIN', 'Claire Anne', 'F', '1984-03-12', '75', '111', '045', { address: { line: '8 avenue Parmentier', postalCode: '75011', city: 'Paris' } }),
  P('DUBOIS', 'Jean-Pierre Marc', 'M', '1951-11-02', '69', '123', '210', { amo: { regime: 'Régime général', caisse: 'CPAM Démoville (999)', rightsUntil: '2027-06-30', ald: true, css: false, ame: false }, address: { line: '3 place Bellecour', postalCode: '69002', city: 'Lyon' } }),
  P('NGUYEN', 'Thi Lan', 'F', '1992-07-25', '93', '066', '318', { amc: undefined, amo: { regime: 'Régime général', caisse: 'CPAM Démoville (999)', rightsUntil: '2027-03-31', ald: false, css: true, ame: false }, address: { line: '45 rue de la République', postalCode: '93200', city: 'Saint-Denis' } }),
  P('BERNARD', 'Louis Émile', 'M', '1938-01-30', '33', '063', '077', { amo: { regime: 'Régime général', caisse: 'CPAM Démoville (999)', rightsUntil: '2026-09-30', ald: true, css: false, ame: false }, address: { line: '17 cours de l\'Intendance', postalCode: '33000', city: 'Bordeaux' } }),
  P('LEFÈVRE', 'Sophie Marie', 'F', '1979-05-08', '59', '350', '122', { amc: { name: 'Mutuelle Régionale Démo', number: '88888888', contract: 'Essentiel', roc: false }, address: { line: '5 rue Nationale', postalCode: '59000', city: 'Lille' } }),
  P('MOREAU', 'Lucas Antoine', 'M', '2001-09-14', '44', '109', '256', { address: { line: '22 quai de la Fosse', postalCode: '44000', city: 'Nantes' } }),
  P('BENALI', 'Yasmine', 'F', '1968-12-03', '13', '055', '401', { amo: { regime: 'Régime général', caisse: 'CPAM Démoville (999)', rightsUntil: '2027-12-31', ald: true, css: false, ame: false }, address: { line: '9 boulevard Longchamp', postalCode: '13001', city: 'Marseille' } }),
  P('PETIT', 'Hugo', 'M', '2015-02-19', '75', '113', '019', { address: { line: '30 rue Oberkampf', postalCode: '75011', city: 'Paris' } }),
];

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim();

function record(channel: string, summary: string, recipient?: string, ref?: string) {
  run('INSERT INTO outbox(channel, ref, recipient, summary, status, at) VALUES (?,?,?,?,?,?)', channel, ref ?? null, recipient ?? null, summary, 'envoye_simule', now());
}

/** INSi "recherche par traits" (simulated). Returns the reference traits to copy as-is (RNIV). */
export function insiSearch(q: { birthName: string; firstGivenName: string; sex: string; birthDate: string; birthPlaceCode?: string }) {
  record('insi', `Recherche INS par traits (${q.sex}, ${q.birthDate})`);
  const hits = REGISTRY.filter((p) =>
    norm(p.birthName) === norm(q.birthName) && norm(p.givenNames.split(' ')[0]) === norm(q.firstGivenName) && p.sex === q.sex && p.birthDate === q.birthDate,
  );
  if (hits.length !== 1) return { found: false as const, reason: hits.length ? 'Plusieurs identités : vérification manuelle' : 'Aucune identité trouvée' };
  const p = hits[0];
  return {
    found: true as const,
    ins: { matricule: p.nir, oid: INS_OID_TEST_NIR },
    traits: { birthName: p.birthName, givenNames: p.givenNames, sex: p.sex, birthDate: p.birthDate, birthPlaceCode: p.birthPlaceCode },
  };
}

/** Carte Vitale (or ApCV) reading, simulated. Returns beneficiary traits and AMO rights. */
export function readCarteVitale(cardId: string) {
  const p = REGISTRY[Number(cardId)];
  if (!p) return null;
  record('sesam_vitale', 'Lecture carte Vitale (simulée)');
  return {
    beneficiary: { birthName: p.birthName, givenNames: p.givenNames, sex: p.sex, birthDate: p.birthDate, nir: p.nir, address: p.address },
    amo: { ...p.amo, source: 'carte_vitale', readAt: now() },
  };
}

export function demoCards() {
  return REGISTRY.map((p, i) => ({ cardId: String(i), label: `${p.birthName} ${p.givenNames.split(' ')[0]} (${p.birthDate})` }));
}

/** CDRi: consultation des droits AMO (and ROC-enabled AMC) online, simulated. */
export function cdriLookup(nir: string) {
  const p = REGISTRY.find((r) => r.nir === nir);
  record('cdri', 'Consultation des droits intégrée (CDRi)');
  if (!p) return null;
  return { amo: { ...p.amo, source: 'cdri', readAt: now() }, amc: p.amc ? { ...p.amc, source: 'cdri' } : null };
}

/**
 * Other external channels, simulated the same way (ViaTrajectoire, SPEI transport e-prescription,
 * transport platform, OSCOUR RPU file, EFS, teleradiology, regional cancer record (DCC), civil
 * registry, screening centre, ARS adverse-event portal, SMS, push notifications).
 */
export function sendExternal(channel: string, summary: string, recipient?: string, ref?: string) {
  record(channel, summary, recipient, ref);
}

type Med = { name: string; dose: string; date?: string };
/** Dossier pharmaceutique (community dispensations, last 4 months), simulated per demo NIR. */
const DP: Record<number, Med[]> = {
  1: [{ name: 'Metformine 1000 mg', dose: '1 cp matin et soir' }, { name: 'Tiotropium', dose: '1 inhalation par jour' }, { name: 'Atorvastatine 20 mg', dose: '1 cp le soir' }],
  3: [{ name: 'Amlodipine 5 mg', dose: '1 cp le matin' }, { name: 'Apixaban 2,5 mg', dose: '1 cp matin et soir' }, { name: 'Zolpidem 10 mg', dose: '1 cp au coucher' }, { name: 'Paracétamol 1 g', dose: 'si douleur, 3 fois par jour maximum' }],
};
/** Treatments listed in the last documents of the DMP (Mon espace santé), simulated per demo NIR. */
const DMP_MEDS: Record<number, Med[]> = {
  1: [{ name: 'Metformine 1000 mg', dose: '1 cp matin et soir' }, { name: 'Tiotropium', dose: '1 inhalation par jour' }],
  3: [{ name: 'Apixaban 2,5 mg', dose: '1 cp matin et soir' }, { name: 'Amlodipine 5 mg', dose: '1 cp le matin' }, { name: 'Furosémide 40 mg', dose: '1 cp le matin' }],
};
export function dpDispensations(nir: string) {
  record('dp', 'Consultation du dossier pharmaceutique (DP)');
  const i = REGISTRY.findIndex((r) => r.nir === nir);
  return { pharmacy: 'Pharmacie des Tilleuls (démo) — pharmacie.tilleuls@demo.mssante.fr', items: DP[i] ?? [] };
}
export function dmpTreatments(nir: string) {
  record('dmp', 'Consultation du DMP : traitements des derniers documents');
  const i = REGISTRY.findIndex((r) => r.nir === nir);
  return DMP_MEDS[i] ?? [];
}

export function sendMssante(recipient: string, subject: string, ref: string) {
  record('mssante', `MSSanté : ${subject}`, recipient, ref);
}
export function feedDmp(summary: string, ref: string) {
  record('dmp', `Alimentation DMP / Mon espace santé : ${summary}`, 'DMP', ref);
}
export function publishRor(summary: string) {
  record('ror', summary, 'ROR régional');
}
