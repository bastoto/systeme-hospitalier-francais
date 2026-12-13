import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson, sha256 } from '../crypto/envelope.ts';
import { closeTasks, createTask } from './tasks.ts';
import { displayName, getPatient } from './identity.ts';

/**
 * Involuntary psychiatric care (soins sans consentement) and isolation/restraint: a deterministic
 * legal-deadline engine. No AI: fixed rules, server timestamps that cannot be back-dated, alerts
 * before each deadline, the court file assembled from the record, the register derived from the
 * decisions themselves.
 *
 * Evidence: at one hospital 63 % of judge-ordered releases (2018–2022) were for procedural defects;
 * Hauts-de-Seine 2025: certificates post-dated, double handling between two software tools, register
 * errors; CGLPL 2024: weekend admissions back-dated, certificates prepared in advance.
 *
 * The rules below summarise the Code de la santé publique (L3211-2-2, L3211-12-1, L3212-1 to L3212-7,
 * L3213-1, L3222-5-1 as amended in 2022). They are simplified for the demonstration and must be
 * validated by the hospital's legal affairs before use.
 */
export const MODES: Record<string, string> = {
  SDT: 'Soins à la demande d\'un tiers (SDT)',
  SDTU: 'Soins à la demande d\'un tiers en urgence (SDTU)',
  SPI: 'Soins pour péril imminent (SPI)',
  SDRE: 'Soins sur décision du représentant de l\'État (SDRE)',
};

type Signer = 'psychiatre' | 'medecin' | 'externe' | 'bureau';
type Rule = { kind: string; label: string; signer: Signer; modes: string[]; dueH?: number; windowFromH?: number; note: string; distinctFrom?: string[] };

const H = 1, D = 24;
export const RULES: Rule[] = [
  { kind: 'demande_tiers', label: 'Demande du tiers (manuscrite, datée, signée)', signer: 'bureau', modes: ['SDT', 'SDTU'], dueH: 0, note: 'Pièce d\'admission (L3212-1).' },
  { kind: 'certificat_initial_1', label: 'Certificat médical initial n° 1', signer: 'externe', modes: ['SDT', 'SPI'], dueH: 0, note: 'Médecin n\'exerçant pas dans l\'établissement ; moins de 15 jours.' },
  { kind: 'certificat_initial_1', label: 'Certificat médical initial', signer: 'medecin', modes: ['SDTU'], dueH: 0, note: 'Un seul certificat en urgence ; peut émaner d\'un médecin de l\'établissement (L3212-3).' },
  { kind: 'certificat_initial_2', label: 'Certificat médical initial n° 2', signer: 'medecin', modes: ['SDT'], dueH: 0, note: 'Second médecin, distinct du premier.', distinctFrom: ['certificat_initial_1'] },
  { kind: 'arrete_prefet', label: 'Arrêté préfectoral d\'admission', signer: 'bureau', modes: ['SDRE'], dueH: 0, note: 'Sur certificat d\'un psychiatre extérieur à l\'établissement (L3213-1).' },
  { kind: 'decision_admission', label: 'Décision d\'admission du directeur', signer: 'bureau', modes: ['SDT', 'SDTU', 'SPI'], dueH: 24, note: 'Prononcée dès l\'admission (au plus tard dans les 24 h).' },
  { kind: 'information_famille', label: 'Information de la famille ou d\'un proche', signer: 'bureau', modes: ['SPI'], dueH: 24 * H, note: 'Sous 24 h en péril imminent (L3212-1).' },
  { kind: 'examen_somatique', label: 'Examen somatique complet', signer: 'medecin', modes: ['SDT', 'SDTU', 'SPI', 'SDRE'], dueH: 24 * H, note: 'Dans les 24 h (L3211-2-2).' },
  { kind: 'certificat_24h', label: 'Certificat de 24 heures', signer: 'psychiatre', modes: ['SDT', 'SDTU', 'SPI', 'SDRE'], dueH: 24 * H, note: 'Psychiatre de l\'établissement, distinct de l\'auteur du certificat d\'admission.', distinctFrom: ['certificat_initial_1', 'certificat_initial_2'] },
  { kind: 'certificat_72h', label: 'Certificat de 72 heures (forme de la prise en charge)', signer: 'psychiatre', modes: ['SDT', 'SDTU', 'SPI', 'SDRE'], dueH: 72 * H, note: 'En urgence et en péril imminent, psychiatre distinct de celui du certificat de 24 h.', distinctFrom: ['certificat_initial_1'] },
  { kind: 'notification_droits', label: 'Information du patient sur ses droits et les décisions', signer: 'bureau', modes: ['SDT', 'SDTU', 'SPI', 'SDRE'], dueH: 72 * H, note: 'Dès que son état le permet (L3211-3).' },
  { kind: 'decision_maintien', label: 'Décision de maintien (forme de la prise en charge)', signer: 'bureau', modes: ['SDT', 'SDTU', 'SPI', 'SDRE'], dueH: 80 * H, note: 'Après le certificat de 72 h ; arrêté préfectoral en SDRE.' },
  { kind: 'avis_motive', label: 'Avis motivé d\'un psychiatre pour le juge', signer: 'psychiatre', modes: ['SDT', 'SDTU', 'SPI', 'SDRE'], dueH: 7 * D, note: 'Joint à la saisine du juge.' },
  { kind: 'saisine_jld', label: 'Saisine du juge des libertés et de la détention', signer: 'bureau', modes: ['SDT', 'SDTU', 'SPI', 'SDRE'], dueH: 8 * D, note: 'Au plus tard le 8e jour ; le juge statue avant le 12e jour (L3211-12-1).' },
  { kind: 'certificat_mensuel_1', label: 'Certificat mensuel (fin de la première période)', signer: 'psychiatre', modes: ['SDT', 'SDTU', 'SPI', 'SDRE'], windowFromH: 27 * D, dueH: 30 * D, note: 'Dans les 3 derniers jours de chaque période d\'un mois (L3212-7).' },
  { kind: 'saisine_jld_6mois', label: 'Saisine du juge avant 6 mois', signer: 'bureau', modes: ['SDT', 'SDTU', 'SPI', 'SDRE'], dueH: 175 * D, note: 'Contrôle semestriel de l\'hospitalisation complète.' },
];

export const RESTRAINT_RULES = {
  isolement: { periodH: 12, totalH: 48, label: 'Isolement' },
  contention: { periodH: 6, totalH: 24, label: 'Contention' },
} as const;

const SIGNER_LABEL: Record<Signer, string> = { psychiatre: 'Psychiatre de l\'établissement', medecin: 'Médecin', externe: 'Médecin extérieur (pièce reçue)', bureau: 'Bureau des admissions, pour le directeur' };

type Measure = { id: string; patient_id: string; encounter_id: string | null; mode: string; started_at: string; status: string; ended_at: string | null; data_enc: string; created_by: string };
type Doc = { id: string; measure_id: string; kind: string; author_id: string; author_name: string; external: number; signed_at: string; content_enc: string; hash: string };
export type Actor = { id: string; display_name: string; role: string; unit: string | null };

const daad = (id: string) => `psy_documents|${id}|content`;
const addH = (iso: string, h: number) => new Date(Date.parse(iso) + h * 3_600_000).toISOString();
const rulesFor = (mode: string) => RULES.filter((r) => r.modes.includes(mode));

export function canSign(signer: Signer, user: Actor) {
  if (signer === 'psychiatre') return user.role === 'medecin' && user.unit === 'PSY';
  if (signer === 'medecin') return user.role === 'medecin';
  if (signer === 'externe' || signer === 'bureau') return user.role === 'secretaire' || (user.role === 'medecin' && user.unit === 'PSY');
  return false;
}

export function createMeasure(patientId: string, mode: string, encounterId: string | null, tiers: { name?: string; relation?: string } | null, user: Actor) {
  if (!MODES[mode]) throw new Error('Mode d\'admission inconnu');
  if (!getPatient(patientId)) throw new Error('Patient introuvable');
  if (get("SELECT 1 FROM psy_measures WHERE patient_id = ? AND status = 'active'", patientId)) throw new Error('Une mesure est déjà en cours pour ce patient');
  const id = crypto.randomUUID();
  run('INSERT INTO psy_measures(id, patient_id, encounter_id, mode, started_at, status, data_enc, created_by) VALUES (?,?,?,?,?,?,?,?)',
    id, patientId, encounterId, mode, now(), 'active', sealJson({ tiers }, `psy_measures|${id}|data`), user.id);
  return id;
}

/** Records a signed document. The timestamp is the server's: a document cannot be back-dated. */
export function signDocument(measureId: string, kind: string, x: { text: string; authorName?: string; documentDate?: string }, user: Actor) {
  const m = get<Measure>('SELECT * FROM psy_measures WHERE id = ?', measureId);
  if (!m || m.status !== 'active') throw new Error('Mesure non active');
  const rule = rulesFor(m.mode).find((r) => r.kind === kind);
  if (!rule) throw new Error('Pièce non prévue pour ce mode d\'admission');
  if (!canSign(rule.signer, user)) throw new Error(`Signataire non habilité : ${SIGNER_LABEL[rule.signer]}`);
  if (get('SELECT 1 FROM psy_documents WHERE measure_id = ? AND kind = ?', measureId, kind)) throw new Error('Pièce déjà enregistrée (aucune modification possible ; rédiger un rectificatif si nécessaire)');
  const external = rule.signer === 'externe';
  const authorName = external || rule.kind === 'demande_tiers' || rule.kind === 'arrete_prefet' ? (x.authorName ?? '').trim() : user.display_name;
  if (!authorName) throw new Error('Indiquez l\'auteur de la pièce reçue');
  if (rule.distinctFrom) {
    const prior = all<{ author_id: string; author_name: string; external: number }>(`SELECT author_id, author_name, external FROM psy_documents WHERE measure_id = ? AND kind IN (${rule.distinctFrom.map(() => '?').join(',')})`, measureId, ...rule.distinctFrom);
    // SDTU/SPI: the 72 h certificate must come from a psychiatrist other than the 24 h one.
    if (kind === 'certificat_72h' && ['SDTU', 'SPI'].includes(m.mode)) {
      const c24 = get<{ author_id: string }>("SELECT author_id FROM psy_documents WHERE measure_id = ? AND kind = 'certificat_24h'", measureId);
      if (c24) prior.push({ author_id: c24.author_id, author_name: '', external: 0 });
    }
    if (prior.some((p) => (p.external ? p.author_name.toLowerCase() === authorName.toLowerCase() : p.author_id === user.id))) throw new Error('Ce certificat doit être établi par un autre médecin que les précédents');
  }
  if (rule.kind === 'certificat_initial_1' && m.mode === 'SDT' && x.documentDate) {
    if (Date.now() - Date.parse(x.documentDate) > 15 * 86_400_000) throw new Error('Certificat de plus de 15 jours : non recevable');
  }
  if (x.text.trim().length < 15) throw new Error('Contenu insuffisant : un certificat doit être circonstancié');
  const id = crypto.randomUUID();
  const content = { text: x.text.trim(), documentDate: x.documentDate ?? null };
  run('INSERT INTO psy_documents(id, measure_id, kind, author_id, author_name, external, signed_at, content_enc, hash) VALUES (?,?,?,?,?,?,?,?,?)',
    id, measureId, kind, user.id, authorName, external ? 1 : 0, now(), sealJson(content, daad(id)), sha256(JSON.stringify(content) + authorName));
  closeTasks('psy_echeance', `${measureId}:${kind}`, user.id);
  return id;
}

export function checklist(m: Measure) {
  const docs = all<Doc>('SELECT * FROM psy_documents WHERE measure_id = ?', m.id);
  const t = Date.now();
  return rulesFor(m.mode).map((r) => {
    const doc = docs.find((d) => d.kind === r.kind);
    // Admission pieces (due at admission) must be recorded within 2 h of the admission time.
    const due = addH(m.started_at, r.dueH || 2);
    const windowStart = r.windowFromH != null ? addH(m.started_at, r.windowFromH) : null;
    let state: 'fait' | 'fait_hors_delai' | 'a_faire' | 'bientot' | 'en_retard' | 'a_venir';
    if (doc) state = Date.parse(doc.signed_at) > Date.parse(due) + 60_000 || (windowStart && Date.parse(doc.signed_at) < Date.parse(windowStart)) ? 'fait_hors_delai' : 'fait';
    else if (Date.parse(due) < t) state = 'en_retard';
    else if (windowStart && Date.parse(windowStart) > t) state = 'a_venir';
    else if (Date.parse(due) - t < 6 * 3_600_000) state = 'bientot';
    else state = 'a_faire';
    return {
      kind: r.kind, label: r.label, signer: r.signer, signerLabel: SIGNER_LABEL[r.signer], note: r.note, due, windowStart, state,
      doc: doc ? { id: doc.id, author: doc.author_name, signedAt: doc.signed_at, external: Boolean(doc.external), text: openJson<{ text: string }>(doc.content_enc, daad(doc.id)).text } : null,
    };
  });
}

export function measureView(m: Measure) {
  const p = getPatient(m.patient_id);
  const items = checklist(m);
  const pending = items.filter((i) => !i.doc && i.state !== 'a_venir').sort((a, b) => a.due.localeCompare(b.due));
  return {
    id: m.id, patientId: m.patient_id, patientName: p ? displayName(p.identity) : '?', encounterId: m.encounter_id, mode: m.mode, modeLabel: MODES[m.mode],
    startedAt: m.started_at, status: m.status, tiers: openJson<{ tiers: { name?: string; relation?: string } | null }>(m.data_enc, `psy_measures|${m.id}|data`).tiers,
    items, next: pending[0] ?? null, late: items.filter((i) => i.state === 'en_retard').length, lateSigned: items.filter((i) => i.state === 'fait_hors_delai').length,
    restraints: restraintsFor(m.patient_id),
  };
}

export const listMeasures = (status = 'active') => all<Measure>('SELECT * FROM psy_measures WHERE status = ? ORDER BY started_at DESC', status).map(measureView);
export const getMeasure = (id: string) => { const m = get<Measure>('SELECT * FROM psy_measures WHERE id = ?', id); return m ? measureView(m) : null; };

export function endMeasure(id: string, user: Actor, reason: string) {
  if (!canSign('bureau', user)) throw new Error('Décision réservée au directeur (bureau des admissions)');
  run("UPDATE psy_measures SET status = 'levee', ended_at = ? WHERE id = ? AND status = 'active'", now(), id);
  run("UPDATE tasks SET status = 'fait', done_at = ?, done_by = ? WHERE kind = 'psy_echeance' AND ref LIKE ? AND status = 'a_faire'", now(), user.id, `${id}:%`);
  void reason;
}

/* ---------------- Isolation and restraint ---------------- */

type Restraint = { id: string; patient_id: string; measure_id: string | null; kind: 'isolement' | 'contention'; started_at: string; current_until: string; ended_at: string | null; reason_enc: string; decided_by: string; jld_informed_at: string | null };

function restraintView(r: Restraint) {
  const rule = RESTRAINT_RULES[r.kind];
  const decisions = all<{ kind: string; by_name: string; at: string; until: string | null }>('SELECT kind, by_name, at, until FROM psy_restraint_decisions WHERE restraint_id = ? ORDER BY id', r.id);
  const end = r.ended_at ? Date.parse(r.ended_at) : Date.now();
  const totalH = (end - Date.parse(r.started_at)) / 3_600_000;
  // Duration authorised by the decisions so far: a renewal that takes the measure past the legal total
  // triggers the judge's information at once, not when the total is actually reached.
  const authorisedH = ((r.ended_at ? Date.parse(r.ended_at) : Date.parse(r.current_until)) - Date.parse(r.started_at)) / 3_600_000;
  return {
    id: r.id, kind: r.kind, label: rule.label, startedAt: r.started_at, currentUntil: r.current_until, endedAt: r.ended_at,
    reason: openJson<{ text: string }>(r.reason_enc, `psy_restraints|${r.id}|reason`).text, decisions, totalH: Math.round(totalH * 10) / 10,
    beyondTotal: authorisedH > rule.totalH, jldInformedAt: r.jld_informed_at, needsJld: authorisedH > rule.totalH && !r.jld_informed_at && !r.ended_at,
    expired: !r.ended_at && Date.parse(r.current_until) < Date.now(),
  };
}
export const restraintsFor = (patientId: string) => all<Restraint>('SELECT * FROM psy_restraints WHERE patient_id = ? ORDER BY started_at DESC', patientId).map(restraintView);

export function startRestraint(patientId: string, kind: 'isolement' | 'contention', reason: string, measureId: string | null, user: Actor) {
  if (!canSign('psychiatre', user)) throw new Error('Décision réservée à un psychiatre de l\'établissement');
  if (!RESTRAINT_RULES[kind]) throw new Error('Type de mesure inconnu');
  if (reason.trim().length < 10) throw new Error('Motivez la décision (danger immédiat ou imminent)');
  if (get("SELECT 1 FROM psy_restraints WHERE patient_id = ? AND kind = ? AND ended_at IS NULL", patientId, kind)) throw new Error('Une mesure de ce type est déjà en cours');
  const id = crypto.randomUUID();
  const t = now();
  const until = addH(t, RESTRAINT_RULES[kind].periodH);
  run('INSERT INTO psy_restraints(id, patient_id, measure_id, kind, started_at, current_until, reason_enc, decided_by) VALUES (?,?,?,?,?,?,?,?)',
    id, patientId, measureId, kind, t, until, sealJson({ text: reason.trim() }, `psy_restraints|${id}|reason`), user.id);
  run('INSERT INTO psy_restraint_decisions(restraint_id, kind, by_id, by_name, at, until) VALUES (?,?,?,?,?,?)', id, 'decision', user.id, user.display_name, t, until);
  return id;
}

export function renewRestraint(id: string, user: Actor) {
  if (!canSign('psychiatre', user)) throw new Error('Renouvellement réservé à un psychiatre de l\'établissement');
  const r = get<Restraint>('SELECT * FROM psy_restraints WHERE id = ?', id);
  if (!r || r.ended_at) throw new Error('Mesure terminée');
  const t = now();
  const until = addH(t, RESTRAINT_RULES[r.kind].periodH);
  const lapsed = Date.parse(r.current_until) < Date.parse(t);
  run('UPDATE psy_restraints SET current_until = ? WHERE id = ?', until, id);
  run('INSERT INTO psy_restraint_decisions(restraint_id, kind, by_id, by_name, at, until) VALUES (?,?,?,?,?,?)', id, lapsed ? 'renouvellement_hors_delai' : 'renouvellement', user.id, user.display_name, t, until);
  closeTasks('psy_contention', id, user.id);
  const v = restraintView({ ...r, current_until: until });
  if (v.beyondTotal && !r.jld_informed_at) {
    const p = getPatient(r.patient_id);
    createTask({ kind: 'psy_jld_info', role: 'secretaire', unit: 'PSY', priority: 'urgente', patientId: r.patient_id, ref: id, by: user.id,
      title: `Informer sans délai le JLD : ${RESTRAINT_RULES[r.kind].label.toLowerCase()} au-delà de ${RESTRAINT_RULES[r.kind].totalH} h (${p ? displayName(p.identity) : ''})`,
      detail: 'Renouvellement exceptionnel (L3222-5-1) : le directeur informe le juge, ainsi qu\'un proche du patient.' });
  }
  return { lapsed };
}

export function endRestraint(id: string, user: Actor) {
  if (!canSign('psychiatre', user) && user.role !== 'infirmier') throw new Error('Levée réservée à l\'équipe de psychiatrie');
  run('UPDATE psy_restraints SET ended_at = ? WHERE id = ? AND ended_at IS NULL', now(), id);
  run('INSERT INTO psy_restraint_decisions(restraint_id, kind, by_id, by_name, at, until) VALUES (?,?,?,?,?,?)', id, 'levee', user.id, user.display_name, now(), null);
  closeTasks('psy_contention', id, user.id);
}

export function markJldInformed(id: string, user: Actor) {
  if (!canSign('bureau', user)) throw new Error('Réservé au bureau des admissions');
  run('UPDATE psy_restraints SET jld_informed_at = ? WHERE id = ?', now(), id);
  run('INSERT INTO psy_restraint_decisions(restraint_id, kind, by_id, by_name, at, until) VALUES (?,?,?,?,?,?)', id, 'information_jld', user.id, user.display_name, now(), null);
  closeTasks('psy_jld_info', id, user.id);
}

/** The legal register (L3222-5-1), derived from the decisions: nothing is entered twice. */
export function register() {
  return all<Restraint>('SELECT * FROM psy_restraints ORDER BY started_at DESC').map((r) => {
    const v = restraintView(r);
    const p = getPatient(r.patient_id);
    return { ...v, patientName: p ? displayName(p.identity) : '?', ipp: p?.ipp ?? '', decidedBy: v.decisions[0]?.by_name ?? '?', renewals: v.decisions.filter((d) => d.kind.startsWith('renouvellement')).length };
  });
}

/** Court file (saisine du JLD), assembled from the signed documents, in order. */
export function jldFile(measureId: string) {
  const m = getMeasure(measureId);
  if (!m) throw new Error('Mesure introuvable');
  const p = getPatient(m.patientId)!;
  const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
  const dt = (s: string | null) => (s ? new Date(s).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
  const rows = m.items.map((i) => `<tr><td>${esc(i.label)}</td><td>${i.doc ? esc(i.doc.author) : '<b>manquant</b>'}</td><td>${dt(i.doc?.signedAt ?? null)}</td><td>${dt(i.due)}</td><td>${i.state === 'fait' ? 'dans le délai' : i.state === 'fait_hors_delai' ? '<b>hors délai</b>' : i.state === 'a_venir' ? 'à venir' : '<b>non produit</b>'}</td></tr>`).join('');
  const restraints = m.restraints.map((r) => `<li>${esc(r.label)} du ${dt(r.startedAt)} ${r.endedAt ? `au ${dt(r.endedAt)}` : '(en cours)'} — ${r.totalH} h, ${r.decisions.length} décision(s)${r.jldInformedAt ? `, juge informé le ${dt(r.jldInformedAt)}` : ''}</li>`).join('');
  return `<article class="doc"><header class="doc-head"><div><b>Saisine du juge des libertés et de la détention</b><br>Pièces de la procédure — ${esc(MODES[m.mode])}</div><div class="doc-meta">Édité le ${dt(now())}</div></header>
    <h2>${esc(displayName(p.identity))}</h2><p>Né(e) ${esc(p.identity.birthName)} le ${new Date(p.identity.birthDate).toLocaleDateString('fr-FR')} · ${esc(p.ipp)} · admission le ${dt(m.startedAt)}</p>
    <h3>Pièces et délais</h3><table class="grid"><tr><th>Pièce</th><th>Auteur</th><th>Signée le</th><th>Échéance</th><th>Statut</th></tr>${rows}</table>
    ${restraints ? `<h3>Isolement et contention</h3><ul>${restraints}</ul>` : ''}
    ${m.items.filter((i) => i.doc).map((i) => `<h3>${esc(i.label)}</h3><p class="ref">${esc(i.doc!.author)} — ${dt(i.doc!.signedAt)}</p><p>${esc(i.doc!.text)}</p>`).join('')}
    <footer class="doc-foot">Horodatages serveur non modifiables ; dossier assemblé automatiquement depuis les pièces signées.</footer></article>`;
}

/** Alerts before each deadline and when a measure lapses. Idempotent (one open task per item). */
export function sweepPsy(actor = 'agent-psychiatrie') {
  for (const m of listMeasures()) {
    for (const i of m.items) {
      if (i.doc || !['bientot', 'en_retard'].includes(i.state)) continue;
      const role = i.signer === 'bureau' || i.signer === 'externe' ? 'secretaire' : 'medecin';
      const ref = `${m.id}:${i.kind}`;
      const existing = get<{ priority: string }>("SELECT priority FROM tasks WHERE kind = 'psy_echeance' AND ref = ? AND status = 'a_faire'", ref);
      if (existing && (existing.priority === 'urgente' || i.state !== 'en_retard')) continue;
      if (existing) closeTasks('psy_echeance', ref, actor);
      createTask({
        kind: 'psy_echeance', role, unit: 'PSY', priority: i.state === 'en_retard' ? 'urgente' : 'haute', patientId: m.patientId, ref, by: actor,
        title: `${i.state === 'en_retard' ? 'Échéance dépassée' : 'Échéance proche'} : ${i.label} — ${m.patientName} (${m.mode})`,
        detail: `À produire avant le ${new Date(i.due).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}. ${i.note}`,
      });
    }
  }
  for (const r of all<Restraint>('SELECT * FROM psy_restraints WHERE ended_at IS NULL')) {
    const left = Date.parse(r.current_until) - Date.now();
    if (left > 3_600_000) continue;
    const p = getPatient(r.patient_id);
    createTask({
      kind: 'psy_contention', role: 'medecin', unit: 'PSY', priority: 'urgente', patientId: r.patient_id, ref: r.id, by: actor,
      title: `${left < 0 ? 'Mesure échue sans décision' : 'Renouveler ou lever'} : ${RESTRAINT_RULES[r.kind].label.toLowerCase()} de ${p ? displayName(p.identity) : ''}`,
      detail: `Période en cours jusqu'à ${new Date(r.current_until).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} (maximum ${RESTRAINT_RULES[r.kind].periodH} h par décision).`,
    });
  }
}
