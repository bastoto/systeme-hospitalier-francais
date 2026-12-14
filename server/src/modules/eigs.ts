import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { getEncounter } from './encounters.ts';
import { getPatient } from './identity.ts';
import { closeTasks, createTask } from './tasks.ts';
import { sendExternal } from './national.ts';
import { aiStatus, chatJson } from './ai.ts';
import { config } from '../config.ts';

/**
 * Serious adverse events (EIGS): draft built from the timeline, declaration stays a human act.
 * Real process (2.17): two-part declaration to the ARS portal — part 1 immediately, part 2 (in-depth
 * analysis) within 3 months (art. R1413-67 et seq. CSP). Evidence: fewer than 7,200 EIGS declared in 2024
 * against 160,000-375,000 estimated; the portal is "peu intuitif"; at Hyères the EIGS was not declared
 * until the ARS asked, 2.5 months later, and staff not involved in care accessed the record many times;
 * Lariboisière ED: events routed upwards by word of mouth.
 * Here the timeline is rebuilt from the record's timestamps and the audit log (who did what, when; no
 * clinical text, no identity), Mistral may draft the narrative from that timeline only (pseudonymised,
 * with a deterministic fallback), the senior clinician and the quality manager each validate, and only
 * then is part 1 sent; part 2 is tracked with its 3-month deadline.
 */
export const CONSEQUENCES: Record<string, string> = { deces: 'Décès', pronostic_vital: 'Mise en jeu du pronostic vital', deficit: 'Probable déficit fonctionnel permanent' };
export const NATURES: Record<string, string> = { retard_prise_en_charge: 'Retard de prise en charge', erreur_medicamenteuse: 'Erreur médicamenteuse', chute: 'Chute', infection: 'Infection associée aux soins', identite: 'Erreur d\'identification', autre: 'Autre' };
type Event = { at: string; what: string; who: string };
type Data = { nature: string; consequence: string; occurredAt: string; immediateMeasures: string; narrative: string; narrativeBy: string; timeline: Event[]; context: { age: number; sex: string; unit: string; kind: string }; accesses: { role: string; n: number }[]; part2: { analysis: string; actions: string } | null };
type Row = { id: string; encounter_id: string; patient_id: string; status: string; data_enc: string; created_by: string; created_at: string; clinician_by: string | null; clinician_at: string | null; quality_by: string | null; quality_at: string | null; part1_at: string | null; part2_due: string | null; part2_at: string | null };
type Actor = { id: string; display_name: string; role: string };
const aad = (id: string) => `eigs_reports|${id}|data`;
const roleName = (id: string | null) => (id ? get<{ role: string }>('SELECT role FROM users WHERE id = ? OR username = ?', id, id)?.role ?? 'agent' : 'agent');
const TRIAGE_ROLE = 'IOA';

/** Timeline of the stay from timestamps only (no clinical text, no names: roles). */
export function timeline(encId: string): Event[] {
  const e = getEncounter(encId)!;
  const ev: Event[] = [{ at: e.arrivalAt, what: `Arrivée (${e.kind === 'urgence' ? 'urgences' : 'hospitalisation'}, ${e.unit})`, who: 'accueil' }];
  if (e.data.triage) ev.push({ at: e.data.triage.at, what: `Tri FRENCH ${e.data.triage.level}`, who: TRIAGE_ROLE });
  const t = get<{ doctor_since: string | null; first_medical_at: string | null }>('SELECT doctor_since, first_medical_at FROM ed_tracking WHERE encounter_id = ?', encId);
  if (t?.first_medical_at) ev.push({ at: t.first_medical_at, what: 'Premier contact médical', who: 'médecin' });
  for (const r of all<{ at: string; by_role: string }>('SELECT at, by_role FROM ed_reevaluations WHERE encounter_id = ?', encId)) ev.push({ at: r.at, what: 'Réévaluation', who: r.by_role });
  for (const m of all<{ kind: string; to_unit: string | null; at: string }>('SELECT kind, to_unit, at FROM movements WHERE encounter_id = ? AND kind != \'admission\'', encId)) ev.push({ at: m.at, what: `Mouvement : ${m.kind.replace('_', ' ')}${m.to_unit ? ` vers ${m.to_unit}` : ''}`, who: 'équipe' });
  for (const o of all<{ unit: string; requested_at: string; answered_at: string | null }>('SELECT unit, requested_at, answered_at FROM opinion_requests WHERE encounter_id = ?', encId)) {
    ev.push({ at: o.requested_at, what: `Demande d'avis ${o.unit}`, who: 'médecin' });
    if (o.answered_at) ev.push({ at: o.answered_at, what: `Réponse de l'avis ${o.unit}`, who: 'médecin spécialiste' });
  }
  for (const b of all<{ kind: string; unit: string | null; at: string }>('SELECT be.kind, be.unit, be.at FROM bed_request_events be JOIN bed_requests br ON br.id = be.request_id WHERE br.encounter_id = ?', encId)) ev.push({ at: b.at, what: `Demande de lit : ${b.kind}${b.unit ? ` (${b.unit})` : ''}`, who: 'gestion des lits' });
  for (const k of all<{ kind: string; title: string; created_at: string; done_at: string | null }>("SELECT kind, title, created_at, done_at FROM tasks WHERE encounter_id = ? AND kind IN ('ed_premier_contact','ed_reevaluation','prise_en_charge','tri')", encId)) {
    ev.push({ at: k.created_at, what: `Alerte : ${k.kind.replace(/_/g, ' ')}`, who: 'agent' });
    if (k.done_at) ev.push({ at: k.done_at, what: `Alerte traitée : ${k.kind.replace(/_/g, ' ')}`, who: 'équipe' });
  }
  for (const c of all<{ kind: string; created_at: string; author_role: string }>("SELECT kind, created_at, author_role FROM clinical_items WHERE encounter_id = ? AND status = 'actif'", encId)) ev.push({ at: c.created_at, what: `Saisie au dossier : ${c.kind}`, who: c.author_role });
  if (e.dischargedAt) ev.push({ at: e.dischargedAt, what: 'Sortie', who: 'équipe' });
  return ev.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Record accesses by role (to spot access by staff not involved in care, as at Hyères). */
function accesses(patientId: string) {
  return all<{ role: string | null; n: number }>("SELECT role, COUNT(*) AS n FROM audit_log WHERE patient_id = ? AND action LIKE 'consultation%' GROUP BY role ORDER BY n DESC", patientId).map((r) => ({ role: r.role ?? '—', n: r.n }));
}

function deterministicNarrative(d: Pick<Data, 'timeline' | 'context' | 'nature'>) {
  const fmt = (iso: string) => new Date(iso).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' });
  const first = d.timeline[0], last = d.timeline.at(-1)!;
  const gaps: string[] = [];
  for (let i = 1; i < d.timeline.length; i++) {
    const h = (Date.parse(d.timeline[i].at) - Date.parse(d.timeline[i - 1].at)) / 3_600_000;
    if (h >= 2) gaps.push(`${Math.round(h * 10) / 10} h entre « ${d.timeline[i - 1].what} » et « ${d.timeline[i].what} »`);
  }
  return `Patient${d.context.sex === 'F' ? 'e' : ''} de ${d.context.age} ans, ${d.context.kind === 'urgence' ? 'pris(e) en charge aux urgences' : `hospitalisé(e) en ${d.context.unit}`}. Chronologie reconstituée depuis les horodatages du dossier : ${d.timeline.length} événements entre le ${fmt(first.at)} et le ${fmt(last.at)}.${gaps.length ? ` Délais notables : ${gaps.slice(0, 4).join(' ; ')}.` : ''} Nature déclarée : ${NATURES[d.nature] ?? d.nature}. L'analyse des causes relève de la partie 2.`;
}

export async function draftEigs(encId: string, x: { nature: string; consequence: string; occurredAt: string; immediateMeasures: string }, user: Actor) {
  if (!NATURES[x.nature]) throw new Error('Nature de l\'événement obligatoire');
  if (!CONSEQUENCES[x.consequence]) throw new Error('Un EIGS suppose un décès, une mise en jeu du pronostic vital ou un probable déficit permanent');
  if (Number.isNaN(Date.parse(x.occurredAt))) throw new Error('Date de survenue invalide');
  const e = getEncounter(encId);
  if (!e) throw new Error('Séjour introuvable');
  const p = getPatient(e.patientId)!;
  const tl = timeline(encId);
  const context = { age: Math.floor((Date.now() - Date.parse(p.identity.birthDate)) / 31_557_600_000), sex: p.identity.sex, unit: e.unit, kind: e.kind };
  let narrative = deterministicNarrative({ timeline: tl, context, nature: x.nature });
  let narrativeBy = 'reconstitution automatique (sans IA)';
  try {
    const st = await aiStatus();
    if (st.ok) {
      const j = (await chatJson('Tu rédiges, en français et en 5 phrases maximum, la description factuelle d\'un événement indésirable grave à partir d\'une chronologie horodatée. Pas de nom, pas d\'hypothèse de cause, pas de jugement. Réponds en JSON {"narrative":"..."}.',
        `Contexte : ${JSON.stringify(context)}. Nature : ${NATURES[x.nature]}. Conséquence : ${CONSEQUENCES[x.consequence]}.\nChronologie :\n${tl.map((t) => `${t.at} — ${t.what} (${t.who})`).join('\n')}`)) as { narrative?: string };
      if (j.narrative && j.narrative.length > 40) { narrative = j.narrative; narrativeBy = `Mistral (${config.mistral.model}), à relire`; }
    }
  } catch { /* deterministic fallback kept */ }
  const data: Data = { nature: x.nature, consequence: x.consequence, occurredAt: new Date(x.occurredAt).toISOString(), immediateMeasures: x.immediateMeasures.trim(), narrative, narrativeBy, timeline: tl, context, accesses: accesses(e.patientId), part2: null };
  const id = crypto.randomUUID();
  run('INSERT INTO eigs_reports(id, encounter_id, patient_id, status, data_enc, created_by, created_at) VALUES (?,?,?,?,?,?,?)', id, encId, e.patientId, 'brouillon', sealJson(data, aad(id)), user.id, now());
  createTask({ kind: 'eigs_validation', role: 'qualite', priority: 'urgente', ref: id, by: user.id, title: `EIGS à valider : ${NATURES[x.nature]} (${e.unit})`, detail: 'Brouillon de la partie 1 préparé depuis la chronologie du dossier. Validation conjointe clinicien senior et qualité avant envoi à l\'ARS.' });
  return id;
}

export function editNarrative(id: string, narrative: string, immediateMeasures?: string) {
  const r = get<Row>('SELECT * FROM eigs_reports WHERE id = ?', id);
  if (!r || r.status !== 'brouillon') throw new Error('Déclaration déjà transmise');
  const d = openJson<Data>(r.data_enc, aad(id));
  d.narrative = narrative.trim(); if (immediateMeasures !== undefined) d.immediateMeasures = immediateMeasures.trim();
  run('UPDATE eigs_reports SET data_enc = ?, clinician_by = NULL, clinician_at = NULL, quality_by = NULL, quality_at = NULL WHERE id = ?', sealJson(d, aad(id)), id);
}

/** Joint validation; part 1 leaves only when both the clinician and the quality manager have signed. */
export function validateEigs(id: string, user: Actor) {
  const r = get<Row>('SELECT * FROM eigs_reports WHERE id = ?', id);
  if (!r || r.status !== 'brouillon') throw new Error('Déclaration déjà transmise');
  if (user.role === 'medecin') run('UPDATE eigs_reports SET clinician_by = ?, clinician_at = ? WHERE id = ?', user.id, now(), id);
  else if (user.role === 'qualite') run('UPDATE eigs_reports SET quality_by = ?, quality_at = ? WHERE id = ?', user.id, now(), id);
  else throw new Error('Validation par un médecin senior et par le responsable qualité');
  const x = get<Row>('SELECT * FROM eigs_reports WHERE id = ?', id)!;
  if (x.clinician_at && x.quality_at) {
    const due = new Date(Date.now() + 91 * 86_400_000).toISOString();
    run("UPDATE eigs_reports SET status = 'partie1_envoyee', part1_at = ?, part2_due = ? WHERE id = ?", now(), due, id);
    const d = openJson<Data>(x.data_enc, aad(id));
    sendExternal('signalement', `EIGS partie 1 : ${NATURES[d.nature]}, ${CONSEQUENCES[d.consequence]} (déclaration anonymisée)`, 'ARS — portail de signalement des événements sanitaires', id);
    closeTasks('eigs_validation', id, user.id);
    createTask({ kind: 'eigs_partie2', role: 'qualite', priority: 'haute', ref: id, by: user.id, title: `EIGS : partie 2 (analyse approfondie) avant le ${new Date(due).toLocaleDateString('fr-FR')}`, detail: 'Analyse des causes (méthode ALARM ou équivalente) et plan d\'actions.' });
    return 'partie1_envoyee';
  }
  return 'en_attente_seconde_validation';
}

export function sendPart2(id: string, x: { analysis: string; actions: string }, user: Actor) {
  const r = get<Row>('SELECT * FROM eigs_reports WHERE id = ?', id);
  if (!r || r.status !== 'partie1_envoyee') throw new Error('Partie 1 non transmise');
  if (user.role !== 'qualite') throw new Error('Réservé au responsable qualité');
  if (x.analysis.trim().length < 20 || x.actions.trim().length < 10) throw new Error('Analyse et plan d\'actions obligatoires');
  const d = openJson<Data>(r.data_enc, aad(id));
  d.part2 = { analysis: x.analysis.trim(), actions: x.actions.trim() };
  run("UPDATE eigs_reports SET status = 'partie2_envoyee', part2_at = ?, data_enc = ? WHERE id = ?", now(), sealJson(d, aad(id)), id);
  sendExternal('signalement', 'EIGS partie 2 : analyse approfondie et plan d\'actions', 'ARS — portail de signalement des événements sanitaires', id);
  closeTasks('eigs_partie2', id, user.id);
}

export function eigsView(r: Row) {
  const d = openJson<Data>(r.data_enc, aad(r.id));
  const name = (id: string | null) => (id ? get<{ display_name: string }>('SELECT display_name FROM users WHERE id = ?', id)?.display_name ?? null : null);
  return { id: r.id, encounterId: r.encounter_id, status: r.status, createdAt: r.created_at, createdByRole: roleName(r.created_by), ...d, natureLabel: NATURES[d.nature], consequenceLabel: CONSEQUENCES[d.consequence],
    clinician: r.clinician_at ? { by: name(r.clinician_by), at: r.clinician_at } : null, quality: r.quality_at ? { by: name(r.quality_by), at: r.quality_at } : null, part1At: r.part1_at, part2Due: r.part2_due, part2At: r.part2_at };
}
export const listEigs = () => all<Row>('SELECT * FROM eigs_reports ORDER BY created_at DESC').map(eigsView);
export const eigsForEncounter = (encId: string) => all<Row>('SELECT * FROM eigs_reports WHERE encounter_id = ? ORDER BY created_at DESC', encId).map(eigsView);
