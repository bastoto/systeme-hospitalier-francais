import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { getEncounter, listClinical, type Encounter } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';
import { getCoverage } from './coverage.ts';
import { sendExternal } from './national.ts';
import { config } from '../config.ts';
import { parisHour } from './time.ts';

/**
 * One ED visit → RPU, billing and tension reporting.
 * Real process (2.1, steps 8-9): RPU coding and billing run on separate circuits after the visit; the
 * tension declaration and stretcher counts are filled in by hand up to four times a day (Hyères).
 * Evidence: only 57 % of RPUs carry a usable reason for visit, "le RPU lui-même n'est pas connecté au
 * PMSI", CCMU severity and billing data are inconsistent (Cour des comptes 2024, recommendations 8-10).
 * Here everything the record already knows (dates, arrival mode, outcome, destination) is derived, the
 * doctor codes only what needs a judgement (reason, CCMU, diagnosis), consistency checks run before the
 * DIM validates, and the patient's ED flat fee (FPU) is computed from the same visit and rights.
 */
export const MOTIFS: { code: string; label: string; kw: string[] }[] = [
  { code: 'R07.4', label: 'Douleur thoracique', kw: ['thorac'] },
  { code: 'N23', label: 'Colique néphrétique, douleur lombaire', kw: ['lombaire', 'néphr', 'nephr'] },
  { code: 'R10.4', label: 'Douleur abdominale', kw: ['abdom'] },
  { code: 'S93.4', label: 'Traumatisme de la cheville', kw: ['cheville'] },
  { code: 'T14.9', label: 'Traumatisme, autre localisation', kw: ['trauma'] },
  { code: 'W19', label: 'Chute', kw: ['chute'] },
  { code: 'R55', label: 'Malaise, syncope', kw: ['malaise', 'syncope'] },
  { code: 'R06.0', label: 'Dyspnée', kw: ['dyspn', 'respir', 'essouffl'] },
  { code: 'R51', label: 'Céphalée', kw: ['céphal', 'cephal'] },
  { code: 'R50.9', label: 'Fièvre', kw: ['fièvre', 'fievre'] },
  { code: 'F43.0', label: 'Crise d\'angoisse, trouble du comportement', kw: ['angoisse', 'comportement', 'agitation', 'psy'] },
];
export const DIAGNOSES: { code: string; label: string }[] = [
  { code: 'N20.1', label: 'Calcul de l\'uretère' }, { code: 'I21.9', label: 'Infarctus aigu du myocarde' }, { code: 'R07.4', label: 'Douleur thoracique, sans précision' },
  { code: 'S93.4', label: 'Entorse de la cheville' }, { code: 'S82.6', label: 'Fracture de la malléole externe' }, { code: 'J18.9', label: 'Pneumopathie, sans précision' },
  { code: 'I50.9', label: 'Insuffisance cardiaque, sans précision' }, { code: 'I48.9', label: 'Fibrillation et flutter auriculaires' }, { code: 'S06.0', label: 'Commotion cérébrale' },
  { code: 'N10', label: 'Néphrite tubulo-interstitielle aiguë (pyélonéphrite)' }, { code: 'R55', label: 'Syncope et collapsus' }, { code: 'F41.0', label: 'Trouble panique' },
  { code: 'J44.1', label: 'BPCO avec exacerbation aiguë' }, { code: 'E11.9', label: 'Diabète de type 2 sans complication' }, { code: 'W19', label: 'Chute, sans précision' },
  { code: 'S72.0', label: 'Fracture du col du fémur' }, { code: 'M16.1', label: 'Coxarthrose primaire' }, { code: 'C18.7', label: 'Tumeur maligne du côlon sigmoïde' }, { code: 'D62', label: 'Anémie posthémorragique aiguë' },
];
export const CCMU: Record<string, string> = {
  '1': 'CCMU 1 — état stable, pas d\'acte complémentaire', '2': 'CCMU 2 — état stable, actes diagnostiques ou thérapeutiques', '3': 'CCMU 3 — état susceptible de s\'aggraver',
  '4': 'CCMU 4 — pronostic vital engagé, sans réanimation', '5': 'CCMU 5 — pronostic vital engagé, avec réanimation', P: 'CCMU P — problème psychologique ou psychiatrique dominant', D: 'CCMU D — décédé à l\'arrivée',
};
/** Patient ED flat fee (forfait patient urgences), simplified rules — amounts are settings to check yearly. */
export const FPU = { full: 19.61, reduced: 8.49 };
const ORIENT_BY_UNIT: Record<string, string> = { UHCD: 'UHCD', MED: 'MED', CARDIO: 'MED', CHIR: 'CHIR', MAT: 'OBST' };

type Coded = { motif: string | null; ccmu: string | null; dp: string | null; das: string[]; notes: string };
const aad = (id: string) => `rpu|${id}|data`;

/** What the record already knows: never typed again. */
export function derive(e: Encounter) {
  const am = (e.data.arrivalMode ?? '').toLowerCase();
  const transport = am.includes('smur') ? 'SMUR' : am.includes('pompier') || am.includes('vsav') ? 'VSAB' : am.includes('ambul') ? 'AMBU' : am.includes('police') || am.includes('gendarm') ? 'FO' : am.includes('hélico') ? 'HELI' : 'PERSO';
  const moves = all<{ kind: string; from_unit: string | null; to_unit: string | null; at: string }>('SELECT kind, from_unit, to_unit, at FROM movements WHERE encounter_id = ? ORDER BY id', e.id);
  const exit = moves.find((m) => m.from_unit === 'URG' && m.to_unit && m.to_unit !== 'URG' && m.kind === 'mutation');
  const left = e.status === 'sorti' && e.unit === 'URG' ? moves.find((m) => m.kind === 'sortie') : undefined;
  let modeSortie: string | null = null, destination: string | null = null, orient: string | null = null, sortie: string | null = null;
  if (exit) {
    sortie = exit.at; modeSortie = '6';
    destination = exit.to_unit === 'PSY' ? '4' : '1';
    orient = ORIENT_BY_UNIT[exit.to_unit!] ?? (exit.to_unit === 'PSY' ? (get("SELECT 1 FROM psy_measures WHERE encounter_id = ? AND mode IN ('SDRE')", e.id) ? 'HO' : get("SELECT 1 FROM psy_measures WHERE encounter_id = ?", e.id) ? 'HDT' : null) : null);
  } else if (left) {
    sortie = left.at;
    const dest = e.data.dischargePlan?.destination;
    if (dest === 'transfert_mco') { modeSortie = '7'; destination = '1'; } else if (dest === 'smr') { modeSortie = '7'; destination = '2'; } else if (dest === 'had') { modeSortie = '8'; destination = '6'; } else { modeSortie = '8'; destination = null; }
  }
  const p = getPatient(e.patientId)!;
  return {
    finess: config.hospital.finess, cp: p.identity.address?.postalCode ?? null, commune: p.identity.address?.city ?? null, naissance: p.identity.birthDate, sexe: p.identity.sex,
    entree: e.arrivalAt, modeEntree: '8', provenance: null as string | null, transport, transportPec: transport === 'SMUR' || transport === 'HELI' ? 'MED' : ['AMBU', 'VSAB'].includes(transport) ? 'PARAMED' : 'AUCUN',
    sortie, modeSortie, destination, orient, hospitalised: Boolean(exit) || ['7'].includes(modeSortie ?? ''),
  };
}

/** Deterministic suggestion from the reason typed at the desk; the doctor confirms. */
export function suggestMotif(reason: string) {
  const r = reason.toLowerCase();
  return MOTIFS.find((m) => m.kw.some((k) => r.includes(k)))?.code ?? null;
}

function coded(encId: string): Coded {
  const r = get<{ data_enc: string }>('SELECT data_enc FROM rpu WHERE encounter_id = ?', encId);
  return r ? openJson<Coded>(r.data_enc, aad(encId)) : { motif: null, ccmu: null, dp: null, das: [], notes: '' };
}

export function billing(e: Encounter, d: ReturnType<typeof derive>) {
  if (d.hospitalised) return { fpu: 0, payer: 'Inclus dans le séjour hospitalier (pas de FPU)', rule: 'hospitalisation' };
  if (!d.sortie) return { fpu: null, payer: 'Passage en cours', rule: 'en_cours' };
  const c = getCoverage(e.patientId)?.coverage;
  if (c?.amo?.css || c?.amo?.ame) return { fpu: FPU.full, payer: c.amo.css ? 'Complémentaire santé solidaire (aucun reste à charge)' : 'AME (aucun reste à charge)', rule: 'css_ame' };
  if (c?.amo?.ald) return { fpu: FPU.reduced, payer: c.amc ? `FPU minoré, complémentaire ${c.amc.name}${c.amc.roc ? ' (ROC)' : ''}` : 'FPU minoré à la charge du patient', rule: 'ald' };
  return { fpu: FPU.full, payer: c?.amc ? `Complémentaire ${c.amc.name}${c.amc.roc ? ' (ROC, tiers payant)' : ''}` : 'Patient (aucune complémentaire connue)', rule: 'standard' };
}

/** Consistency checks before DIM validation (Cour des comptes recommendations 8 to 10). */
export function checks(e: Encounter, c: Coded, d: ReturnType<typeof derive>) {
  const out: { level: 'bloquant' | 'avertissement'; message: string }[] = [];
  if (!c.motif) out.push({ level: 'bloquant', message: 'Motif de recours non codé (43 % des RPU nationaux sont inexploitables sur ce champ).' });
  if (!c.ccmu) out.push({ level: 'bloquant', message: 'Gravité CCMU non renseignée (cotation médicale).' });
  if (d.sortie && !c.dp) out.push({ level: 'bloquant', message: 'Diagnostic principal non codé alors que le passage est terminé.' });
  if (!d.sortie) out.push({ level: 'avertissement', message: 'Passage en cours : mode de sortie et destination seront déduits du dossier.' });
  const t = e.triageLevel;
  if (t && c.ccmu && ['1', '2'].includes(t) && ['1', '2'].includes(c.ccmu)) out.push({ level: 'avertissement', message: `Tri FRENCH ${t} mais CCMU ${c.ccmu} : vérifier la cohérence de la gravité.` });
  if (t && c.ccmu && t === '5' && ['4', '5'].includes(c.ccmu)) out.push({ level: 'avertissement', message: `Tri FRENCH 5 mais CCMU ${c.ccmu} : vérifier la cohérence de la gravité.` });
  if (d.modeSortie === '6' && e.data.dischargePlan?.destination === 'domicile') out.push({ level: 'avertissement', message: 'Projet de sortie « domicile » mais le patient a été hospitalisé : projet à mettre à jour.' });
  if (d.sortie && c.dp && !listClinical(e.patientId, e.id).some((i) => i.kind === 'diagnostic')) out.push({ level: 'avertissement', message: 'Diagnostic codé mais absent du dossier clinique : l\'ajouter pour la lettre de liaison.' });
  return out;
}

export function rpuFor(encId: string) {
  const e = getEncounter(encId);
  if (!e || e.kind !== 'urgence') return null;
  const row = get<{ status: string; updated_at: string; validated_by: string | null; validated_at: string | null; transmitted_at: string | null }>('SELECT status, updated_at, validated_by, validated_at, transmitted_at FROM rpu WHERE encounter_id = ?', encId);
  const c = coded(encId);
  const d = derive(e);
  const list = checks(e, c, d);
  return {
    encounterId: encId, status: row?.status ?? 'brouillon', updatedAt: row?.updated_at ?? null, validatedAt: row?.validated_at ?? null, transmittedAt: row?.transmitted_at ?? null,
    validatedBy: row?.validated_by ? get<{ display_name: string }>('SELECT display_name FROM users WHERE id = ?', row.validated_by)?.display_name : null,
    coded: c, suggestedMotif: c.motif ? null : suggestMotif(e.data.reason), derived: d, triageLevel: e.triageLevel,
    checks: list, complete: !list.some((x) => x.level === 'bloquant'), billing: billing(e, d),
  };
}

export function saveRpu(encId: string, patch: Partial<Coded>, user: { id: string }) {
  const e = getEncounter(encId);
  if (!e || e.kind !== 'urgence') throw new Error('RPU réservé aux passages aux urgences');
  const row = get<{ status: string }>('SELECT status FROM rpu WHERE encounter_id = ?', encId);
  if (row && row.status !== 'brouillon') throw new Error('RPU déjà validé par le DIM');
  const c = coded(encId);
  if (patch.motif !== undefined) { if (patch.motif && !MOTIFS.some((m) => m.code === patch.motif)) throw new Error('Motif hors thésaurus'); c.motif = patch.motif; }
  if (patch.ccmu !== undefined) { if (patch.ccmu && !CCMU[patch.ccmu]) throw new Error('CCMU invalide'); c.ccmu = patch.ccmu; }
  if (patch.dp !== undefined) { if (patch.dp && !DIAGNOSES.some((x) => x.code === patch.dp)) throw new Error('Diagnostic hors liste'); c.dp = patch.dp; }
  if (Array.isArray(patch.das)) c.das = patch.das.filter((x) => DIAGNOSES.some((y) => y.code === x)).slice(0, 5);
  if (typeof patch.notes === 'string') c.notes = patch.notes.slice(0, 500);
  run('INSERT INTO rpu(encounter_id, data_enc, status, updated_by, updated_at) VALUES (?,?,?,?,?) ON CONFLICT(encounter_id) DO UPDATE SET data_enc = excluded.data_enc, updated_by = excluded.updated_by, updated_at = excluded.updated_at',
    encId, sealJson(c, aad(encId)), 'brouillon', user.id, now());
  return rpuFor(encId);
}

export function validateRpu(encId: string, user: { id: string }) {
  const r = rpuFor(encId);
  if (!r) throw new Error('RPU introuvable');
  if (r.status !== 'brouillon') throw new Error('RPU déjà validé');
  if (!r.complete) throw new Error('RPU incomplet : corriger les points bloquants');
  if (!r.derived.sortie) throw new Error('Passage non terminé');
  run('INSERT INTO rpu(encounter_id, data_enc, status, updated_at) VALUES (?,?,?,?) ON CONFLICT(encounter_id) DO NOTHING', encId, sealJson(r.coded, aad(encId)), 'brouillon', now());
  run("UPDATE rpu SET status = 'valide', validated_by = ?, validated_at = ? WHERE encounter_id = ?", user.id, now(), encId);
}

/** OSCOUR-style XML extract of one RPU (format of the regional emergency observatories). */
export function rpuXml(encId: string) {
  const r = rpuFor(encId);
  if (!r) return '';
  const d = r.derived;
  const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '') : '');
  const tag = (k: string, v: string | null | undefined) => `    <${k}>${v ?? ''}</${k}>`;
  return [`  <PATIENT>`, tag('CP', d.cp), tag('COMMUNE', d.commune), tag('NAISSANCE', d.naissance.split('-').reverse().join('/')), tag('SEXE', d.sexe), tag('ENTREE', fmt(d.entree)), tag('MODE_ENTREE', d.modeEntree), tag('PROVENANCE', d.provenance),
    tag('TRANSPORT', d.transport), tag('TRANSPORT_PEC', d.transportPec), tag('MOTIF', r.coded.motif), tag('GRAVITE', r.coded.ccmu), tag('DP', r.coded.dp), `    <LISTE_DA>${r.coded.das.map((x) => `<DA>${x}</DA>`).join('')}</LISTE_DA>`,
    tag('SORTIE', fmt(d.sortie)), tag('MODE_SORTIE', d.modeSortie), tag('DESTINATION', d.destination), tag('ORIENT', d.orient), `  </PATIENT>`].join('\n');
}

/** Daily extraction to the regional observatory (ORU / OSCOUR): validated RPUs only. */
export function transmitRpus(user: { id: string }) {
  const rows = all<{ encounter_id: string }>("SELECT encounter_id FROM rpu WHERE status = 'valide'");
  if (!rows.length) return 0;
  const xml = `<OSCOUR>\n  <ETABLISSEMENT><FINESS>${config.hospital.finess}</FINESS></ETABLISSEMENT>\n${rows.map((r) => rpuXml(r.encounter_id)).join('\n')}\n</OSCOUR>`;
  sendExternal('oscour', `Extraction RPU : ${rows.length} passage(s) validé(s) (${xml.length} octets)`, 'Observatoire régional des urgences', user.id);
  run("UPDATE rpu SET status = 'transmis', transmitted_at = ? WHERE status = 'valide'", now());
  return rows.length;
}

export function rpuWorklist() {
  const encs = all<{ id: string }>("SELECT id FROM encounters WHERE kind = 'urgence' AND arrival_at > ? ORDER BY arrival_at DESC", new Date(Date.now() - 7 * 86_400_000).toISOString());
  return encs.map((x) => {
    const r = rpuFor(x.id)!;
    const e = getEncounter(x.id)!;
    const p = getPatient(e.patientId)!;
    return { encounterId: x.id, patientName: displayName(p.identity), reason: e.data.reason, arrivalAt: e.arrivalAt, status: r.status, complete: r.complete, blocking: r.checks.filter((c) => c.level === 'bloquant').length, ended: Boolean(r.derived.sortie), billing: r.billing };
  });
}

/** Share of ED visits whose RPU has a usable reason and exit mode (baseline 57 % nationally). */
export function rpuExploitability(days = 30) {
  const encs = all<{ id: string }>("SELECT id FROM encounters WHERE kind = 'urgence' AND arrival_at > ?", new Date(Date.now() - days * 86_400_000).toISOString());
  const ended = encs.map((x) => rpuFor(x.id)!).filter((r) => r.derived.sortie);
  const ok = ended.filter((r) => r.coded.motif && r.derived.modeSortie).length;
  return { visits: ended.length, exploitable: ok, rate: ended.length ? Math.round((ok / ended.length) * 100) : null };
}

/* ---------------- Tension declaration derived from the board ---------------- */

/** ED tension figures computed from the live board: replaces the tables typed several times a day. */
export function edTension() {
  const encs = all<{ id: string; status: string; arrival_at: string; bed_id: string | null }>("SELECT id, status, arrival_at, bed_id FROM encounters WHERE unit = 'URG' AND status != 'sorti'");
  const h = (iso: string) => (Date.now() - Date.parse(iso)) / 3_600_000;
  const onStretcher = encs.filter((e) => e.bed_id && get("SELECT 1 FROM beds WHERE id = ? AND kind = 'brancard'", e.bed_id)).length;
  const night = parisHour(new Date()) >= 22 || parisHour(new Date()) < 7;
  return {
    at: now(), present: encs.length, waitingTriage: encs.filter((e) => e.status === 'attente').length,
    over4h: encs.filter((e) => h(e.arrival_at) > 4).length, over8h: encs.filter((e) => h(e.arrival_at) > 8).length,
    waitingBed: get<{ n: number }>("SELECT COUNT(*) AS n FROM bed_requests r JOIN encounters e ON e.id = r.encounter_id WHERE r.status IN ('en_attente','lit_propose') AND e.unit = 'URG'")?.n ?? 0,
    onStretcher, stretcherNight: night ? onStretcher : 0,
  };
}

export function publishTension(user: { id: string }) {
  const t = edTension();
  sendExternal('ror', `Déclaration de tension (automatique) : ${t.present} présents, ${t.waitingTriage} en attente de tri, ${t.over4h} > 4 h, ${t.waitingBed} en attente de lit, ${t.onStretcher} sur brancard`, 'ARS — tableau de bord des urgences', user.id);
  return t;
}

/* ---------------- ED discharge pack ---------------- */

/** What the discharge pack must contain for this visit, and what is already done. */
export function edPack(encId: string) {
  const e = getEncounter(encId);
  if (!e) return null;
  const items = listClinical(e.patientId, encId);
  const docs = all<{ id: string; template: string; status: string }>("SELECT id, template, status FROM documents WHERE encounter_id = ? ORDER BY created_at DESC", encId);
  const doc = (t: string) => docs.find((x) => x.template === t);
  const plan = e.data.dischargePlan;
  const meds = items.filter((i) => i.kind === 'traitement' && i.data.context === 'sortie').length;
  const p = getPatient(e.patientId)!;
  const st = (t: string) => { const x = doc(t); return x ? (x.status === 'brouillon' ? 'a_valider' : 'pret') : 'manquant'; };
  const r = rpuFor(encId);
  const list = [
    { key: 'lettre_liaison', label: 'Lettre au médecin traitant', needed: true, status: st('lettre_liaison'), docId: doc('lettre_liaison')?.id ?? null },
    { key: 'ordonnance_sortie', label: `Ordonnance de sortie (${meds} ligne(s))`, needed: meds > 0, status: st('ordonnance_sortie'), docId: doc('ordonnance_sortie')?.id ?? null },
    { key: 'arret_travail', label: 'Arrêt de travail', needed: Boolean(plan?.workStop?.needed || e.data.workAccident), status: st('arret_travail'), docId: doc('arret_travail')?.id ?? null },
    { key: 'transport', label: 'Prescription de transport', needed: Boolean(plan?.transport?.needed), status: st('transport'), docId: doc('transport')?.id ?? null },
    { key: 'rpu', label: 'RPU (motif, CCMU, diagnostic)', needed: e.kind === 'urgence', status: r?.complete ? 'pret' : 'manquant', docId: null },
  ].filter((x) => x.needed);
  return {
    planned: Boolean(plan), destination: plan?.destination ?? null, gpKnown: Boolean(p.identity.gp), gpMssante: Boolean(p.identity.gp?.mssante),
    items: list, ready: list.every((x) => x.status === 'pret'),
    completeness: [
      { label: 'Diagnostic structuré', ok: items.some((i) => i.kind === 'diagnostic') },
      { label: 'Traitement de sortie structuré', ok: meds > 0 || !items.some((i) => i.kind === 'traitement') },
      { label: 'Suites à donner', ok: Boolean(plan?.followUp) },
      { label: 'Destinataire (médecin traitant) identifié', ok: Boolean(p.identity.gp) },
    ],
  };
}
