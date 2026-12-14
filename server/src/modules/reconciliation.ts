import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { getEncounter, listClinical, patientEncounters } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';
import { closeTasks, createTask } from './tasks.ts';
import { dmpTreatments, dpDispensations, sendMssante } from './national.ts';
import { esc, fmtD, identityBlock, storeDocument } from './documents.ts';

/**
 * Medication reconciliation workspace (conciliation médicamenteuse).
 * Real process (2.7): admission reconciliation in 61 % of hospitals, for selected patients; discharge
 * reconciliation in 35 %; software integrates a reconciliation step in only 40 %; 84 % never inform the
 * community pharmacist and about half of those who do use fax (HAS 2020); 26-66 min per patient (HAS
 * Med'Rec, Bichat 66 min); HUS Strasbourg ED: 52 min of student time plus 17 min of pharmacist time.
 * Here the sources are pre-loaded (DMP, pharmacy record DP, previous stays, admission prescription), the
 * pharmacist builds the best possible medication history (BMO) by confirming lines, every discrepancy
 * with the prescription must be classified by the doctor (intentional, documented / unintentional,
 * corrected), and the discharge sheet goes to the community pharmacist by MSSanté. No dosing advice.
 */
export const SOURCES: Record<string, string> = { dmp: 'DMP (Mon espace santé)', dp: 'Dossier pharmaceutique (officine)', sejours: 'Séjours précédents', entretien: 'Entretien avec le patient / l\'entourage', prescription: 'Prescription hospitalière' };
type Line = { name: string; dose: string; sources: string[]; confirmed: boolean; note?: string };
type Discrepancy = { key: string; name: string; kind: 'omission' | 'ajout' | 'modification'; bmoDose: string | null; rxDose: string | null; decision: 'intentionnelle' | 'non_intentionnelle' | null; comment: string | null; decidedBy: string | null };
type Data = { sources: { key: string; label: string; items: { name: string; dose: string }[]; detail?: string }[]; bmo: Line[]; discrepancies: Discrepancy[]; pharmacy: string | null; pharmacistName: string };
type Row = { id: string; encounter_id: string; patient_id: string; phase: string; status: string; data_enc: string; pharmacist_id: string; started_at: string; validated_at: string | null; sent_at: string | null };
type Actor = { id: string; display_name: string };
const aad = (id: string) => `med_reconciliations|${id}|data`;

/** Molecule key: first word, accents removed (enough to align "Apixaban 2,5 mg" across sources). */
export const molecule = (name: string) => name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[\s,]/)[0];

function prescription(encId: string, phase: string) {
  const e = getEncounter(encId)!;
  return listClinical(e.patientId, encId).filter((i) => i.kind === 'traitement' && i.encounterId === encId && (phase === 'sortie' ? i.data.context === 'sortie' : i.data.context !== 'sortie'))
    .map((i) => ({ name: String(i.data.name), dose: String(i.data.dose ?? '') }));
}

const norm = (s: string) => s.replace(/\s/g, '').toLowerCase();
const strength = (s: string) => s.match(/\d+(?:[.,]\d+)?/)?.[0] ?? '';

function discrepancies(bmo: Line[], rx: { name: string; dose: string }[], previous: Discrepancy[] = []): Discrepancy[] {
  const out: Discrepancy[] = [];
  const keep = (d: Omit<Discrepancy, 'decision' | 'comment' | 'decidedBy'>) => { const p = previous.find((x) => x.key === d.key); out.push({ ...d, decision: p?.decision ?? null, comment: p?.comment ?? null, decidedBy: p?.decidedBy ?? null }); };
  for (const l of bmo.filter((x) => x.confirmed)) {
    const m = rx.find((r) => molecule(r.name) === molecule(l.name));
    if (!m) keep({ key: `omission:${molecule(l.name)}`, name: l.name, kind: 'omission', bmoDose: l.dose, rxDose: null });
    else if (norm(m.dose) !== norm(l.dose) || strength(m.name) !== strength(l.name)) keep({ key: `modification:${molecule(l.name)}`, name: l.name, kind: 'modification', bmoDose: `${l.name} — ${l.dose}`, rxDose: `${m.name} — ${m.dose}` });
  }
  for (const r of rx) if (!bmo.some((l) => l.confirmed && molecule(l.name) === molecule(r.name))) keep({ key: `ajout:${molecule(r.name)}`, name: r.name, kind: 'ajout', bmoDose: null, rxDose: r.dose });
  return out;
}

/** Opens the workspace with every source already loaded: the pharmacist confirms instead of collecting. */
export function startReconciliation(encId: string, phase: 'entree' | 'sortie', user: Actor) {
  const e = getEncounter(encId);
  if (!e || e.status === 'sorti') throw new Error('Séjour non actif');
  const open = get<{ id: string }>("SELECT id FROM med_reconciliations WHERE encounter_id = ? AND phase = ?", encId, phase);
  if (open) return open.id;
  const p = getPatient(e.patientId)!;
  const sources: Data['sources'] = [];
  let pharmacy: string | null = null;
  if (p.identity.ins && p.status === 'qualifiee') {
    sources.push({ key: 'dmp', label: SOURCES.dmp, items: dmpTreatments(p.identity.ins.matricule) });
    const dp = dpDispensations(p.identity.ins.matricule);
    pharmacy = dp.pharmacy;
    sources.push({ key: 'dp', label: SOURCES.dp, items: dp.items, detail: dp.pharmacy });
  } else sources.push({ key: 'dmp', label: SOURCES.dmp, items: [], detail: 'Non consultable : INS non qualifiée' });
  const prev = patientEncounters(e.patientId).filter((x) => x.id !== encId && x.status === 'sorti');
  const prevMeds = prev.flatMap((x) => listClinical(e.patientId, x.id).filter((i) => i.kind === 'traitement' && i.data.context === 'sortie' && i.encounterId === x.id).map((i) => ({ name: String(i.data.name), dose: String(i.data.dose ?? '') })));
  sources.push({ key: 'sejours', label: SOURCES.sejours, items: prevMeds, detail: prev.length ? `${prev.length} séjour(s)` : 'Aucun séjour précédent' });
  if (phase === 'sortie') {
    const entry = get<Row>("SELECT * FROM med_reconciliations WHERE encounter_id = ? AND phase = 'entree' AND status = 'validee'", encId);
    if (entry) sources.push({ key: 'entree', label: 'Bilan médicamenteux validé à l\'entrée', items: openJson<Data>(entry.data_enc, aad(entry.id)).bmo.filter((l) => l.confirmed).map((l) => ({ name: l.name, dose: l.dose })) });
  }
  const rx = prescription(encId, phase);
  sources.push({ key: 'prescription', label: phase === 'sortie' ? 'Ordonnance de sortie' : SOURCES.prescription, items: rx });
  // Candidate BMO: every line from the out-of-hospital sources, merged by molecule, source agreement shown.
  const bmo: Line[] = [];
  for (const s of sources.filter((x) => x.key !== 'prescription')) {
    for (const it of s.items) {
      const ex = bmo.find((l) => molecule(l.name) === molecule(it.name));
      if (ex) { if (!ex.sources.includes(s.key)) ex.sources.push(s.key); } else bmo.push({ name: it.name, dose: it.dose, sources: [s.key], confirmed: false });
    }
  }
  const id = crypto.randomUUID();
  const data: Data = { sources, bmo, discrepancies: [], pharmacy, pharmacistName: user.display_name };
  run('INSERT INTO med_reconciliations(id, encounter_id, patient_id, phase, status, data_enc, pharmacist_id, started_at) VALUES (?,?,?,?,?,?,?,?)', id, encId, e.patientId, phase, 'en_cours', sealJson(data, aad(id)), user.id, now());
  closeTasks('conciliation', encId, user.id);
  return id;
}

const load = (id: string) => { const r = get<Row>('SELECT * FROM med_reconciliations WHERE id = ?', id); if (!r) throw new Error('Conciliation introuvable'); return { r, d: openJson<Data>(r.data_enc, aad(id)) }; };
const save = (id: string, d: Data) => run('UPDATE med_reconciliations SET data_enc = ? WHERE id = ?', sealJson(d, aad(id)), id);

/** The pharmacist confirms BMO lines (or adds one from the interview); discrepancies are recomputed. */
export function updateBmo(id: string, x: { confirm?: string[]; add?: { name: string; dose: string } | null; remove?: string[] }, user: Actor) {
  const { r, d } = load(id);
  if (r.status !== 'en_cours') throw new Error('Conciliation validée');
  for (const l of d.bmo) if (x.confirm) l.confirmed = x.confirm.includes(molecule(l.name));
  if (x.add?.name?.trim()) {
    const ex = d.bmo.find((l) => molecule(l.name) === molecule(x.add!.name));
    if (ex) { if (!ex.sources.includes('entretien')) ex.sources.push('entretien'); ex.confirmed = true; } else d.bmo.push({ name: x.add.name.trim(), dose: x.add.dose?.trim() ?? '', sources: ['entretien'], confirmed: true });
  }
  if (x.remove) d.bmo = d.bmo.filter((l) => !x.remove!.includes(molecule(l.name)));
  d.discrepancies = discrepancies(d.bmo, prescription(r.encounter_id, r.phase), d.discrepancies);
  save(id, d);
  const pending = d.discrepancies.filter((x) => !x.decision).length;
  if (pending) {
    const e = getEncounter(r.encounter_id)!;
    const p = getPatient(r.patient_id)!;
    createTask({ kind: 'conciliation_ecart', role: 'medecin', unit: e.unit, priority: 'haute', patientId: r.patient_id, encounterId: r.encounter_id, ref: id, by: user.id,
      title: `${pending} divergence(s) médicamenteuse(s) à statuer : ${displayName(p.identity)}`, detail: `Conciliation ${r.phase === 'sortie' ? 'de sortie' : 'd\'entrée'} par ${user.display_name}. Indiquer pour chaque écart s'il est intentionnel (documenté) ou à corriger.` });
  } else closeTasks('conciliation_ecart', id, user.id);
}

/** The doctor classifies each discrepancy. Unintentional ones must be corrected in the prescription. */
export function decide(id: string, key: string, decision: 'intentionnelle' | 'non_intentionnelle', comment: string, user: Actor) {
  const { r, d } = load(id);
  if (r.status !== 'en_cours') throw new Error('Conciliation validée');
  const x = d.discrepancies.find((y) => y.key === key);
  if (!x) throw new Error('Divergence introuvable');
  if (decision === 'intentionnelle' && comment.trim().length < 3) throw new Error('Une divergence intentionnelle doit être documentée');
  x.decision = decision; x.comment = comment.trim() || null; x.decidedBy = user.display_name;
  save(id, d);
  if (d.discrepancies.every((y) => y.decision)) closeTasks('conciliation_ecart', id, user.id);
}

/** Validation by the pharmacist: all discrepancies classified; unintentional ones corrected. */
export function validateReconciliation(id: string, user: Actor) {
  const { r, d } = load(id);
  if (r.status !== 'en_cours') throw new Error('Déjà validée');
  if (!d.bmo.some((l) => l.confirmed)) throw new Error('Bilan médicamenteux vide : confirmez au moins une ligne');
  d.discrepancies = discrepancies(d.bmo, prescription(r.encounter_id, r.phase), d.discrepancies);
  const undecided = d.discrepancies.filter((x) => !x.decision);
  if (undecided.length) throw new Error(`${undecided.length} divergence(s) non statuée(s) par le médecin`);
  const uncorrected = d.discrepancies.filter((x) => x.decision === 'non_intentionnelle');
  if (uncorrected.length) throw new Error(`Divergence(s) non intentionnelle(s) encore présente(s) dans la prescription : ${uncorrected.map((x) => x.name).join(', ')}`);
  save(id, d);
  run("UPDATE med_reconciliations SET status = 'validee', validated_at = ? WHERE id = ?", now(), id);
  if (r.phase === 'sortie') return sendToPharmacy(id, user);
  return null;
}

/** Discharge sheet built from the validated reconciliation, sent to the community pharmacist (no fax). */
function sendToPharmacy(id: string, user: Actor) {
  const { r, d } = load(id);
  const p = getPatient(r.patient_id)!;
  const rx = prescription(r.encounter_id, 'sortie');
  const changes = d.discrepancies.map((x) => `<tr><td>${esc(x.name)}</td><td>${{ omission: 'Arrêté', ajout: 'Nouveau', modification: 'Modifié' }[x.kind]}</td><td>${esc(x.comment ?? '')}</td></tr>`).join('');
  const inner = `<h2>Fiche de conciliation médicamenteuse de sortie</h2><p class="ref">Destinataire : ${esc(d.pharmacy ?? 'pharmacien d\'officine')} — copie médecin traitant</p>${identityBlock(p)}
    <h3>Traitement de sortie</h3><table class="grid"><tr><th>Médicament</th><th>Posologie</th></tr>${rx.map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(m.dose)}</td></tr>`).join('')}</table>
    <h3>Modifications par rapport au traitement habituel</h3>${changes ? `<table class="grid"><tr><th>Médicament</th><th>Changement</th><th>Justification</th></tr>${changes}</table>` : '<p>Aucune modification.</p>'}
    <p class="sig">Pharmacien : ${esc(user.display_name)} — conciliation validée le ${fmtD(now())}</p>`;
  const doc = storeDocument({ patientId: r.patient_id, encounterId: r.encounter_id, template: 'conciliation', title: 'Fiche de conciliation de sortie', inner, status: 'valide', author: { id: user.id, name: user.display_name } });
  const addr = d.pharmacy?.match(/[\w.+-]+@[\w.-]+/)?.[0] ?? null;
  if (addr) { sendMssante(addr, `Conciliation de sortie — ${p.ipp}`, doc); run('UPDATE med_reconciliations SET sent_at = ? WHERE id = ?', now(), id); run("UPDATE documents SET status = 'envoye' WHERE id = ?", doc); }
  if (p.identity.gp?.mssante) sendMssante(p.identity.gp.mssante, `Conciliation de sortie — ${p.ipp}`, doc);
  return doc;
}

export function reconciliationView(r: Row) {
  const d = openJson<Data>(r.data_enc, aad(r.id));
  const p = getPatient(r.patient_id);
  return { id: r.id, encounterId: r.encounter_id, patientName: p ? displayName(p.identity) : '?', phase: r.phase, status: r.status, startedAt: r.started_at, validatedAt: r.validated_at, sentAt: r.sent_at, ...d };
}
export const reconciliationsFor = (encId: string) => all<Row>('SELECT * FROM med_reconciliations WHERE encounter_id = ? ORDER BY started_at', encId).map(reconciliationView);

/** Worklist (HAS priority criteria, simplified): patients aged 65 or over, hospitalised, not yet reconciled. */
export function worklist() {
  const rows = all<{ id: string; patient_id: string; unit: string; arrival_at: string }>("SELECT id, patient_id, unit, arrival_at FROM encounters WHERE status != 'sorti' AND kind = 'hospitalisation' AND unit NOT IN ('PSY','MAT')");
  return rows.map((e) => {
    const p = getPatient(e.patient_id)!;
    const age = Math.floor((Date.now() - Date.parse(p.identity.birthDate)) / 31_557_600_000);
    const recs = all<Row>('SELECT * FROM med_reconciliations WHERE encounter_id = ?', e.id);
    const entry = recs.find((x) => x.phase === 'entree');
    return { encounterId: e.id, patientName: displayName(p.identity), age, unit: e.unit, arrivalAt: e.arrival_at, priority: age >= 65, insQualified: p.status === 'qualifiee', entry: entry ? entry.status : null, exit: recs.find((x) => x.phase === 'sortie')?.status ?? null, id: entry?.id ?? null };
  }).sort((a, b) => Number(b.priority) - Number(a.priority) || Number(Boolean(a.entry)) - Number(Boolean(b.entry)));
}
