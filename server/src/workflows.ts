import { all, get, nextCounter, now, run } from './db.ts';
import { on } from './events.ts';
import { displayName, findDuplicates, getPatient } from './modules/identity.ts';
import { getCoverage } from './modules/coverage.ts';
import { getEncounter, listClinical } from './modules/encounters.ts';
import { generateDocument, getDocument, markSent } from './modules/documents.ts';
import { draftDischargeSynthesis } from './modules/ai.ts';
import { closeTasks, createTask } from './modules/tasks.ts';
import { feedDmp, sendMssante } from './modules/national.ts';
import { prescribeTransport } from './modules/transport.ts';

/**
 * Automation agents. Each one reacts to a domain event, does the repetitive work
 * (checks, pre-filling, drafting, routing, sending) and hands decisions to a person
 * through a task. They never make a clinical decision.
 */

const FIELDS_PER_TEMPLATE: Record<string, number> = { etiquettes: 7, bulletin_situation: 9, personne_confiance: 9, lettre_liaison: 16, transport: 13, arret_travail: 12, demande_smr: 15, ordonnance_sortie: 10, demande_had: 22 };
export function countReuse(template: string) {
  const n = FIELDS_PER_TEMPLATE[template] ?? 5;
  for (let i = 0; i < n; i++) nextCounter('fields_reused');
}

function hl7(event: string, summary: string, ref: string) {
  run('INSERT INTO outbox(channel, ref, recipient, summary, status, at) VALUES (?,?,?,?,?,?)', 'hl7', ref, 'Applications existantes (EAI)', `HL7 v2 ${event} — ${summary}`, 'envoye_simule', now());
}

/* Identity-vigilance agent: duplicate suspicion on every identity creation or change. */
on('patient.saved', 'Agent identitovigilance (doublons)', (p: { id: string }, ctx) => {
  const patient = getPatient(p.id);
  if (!patient) return;
  const dups = findDuplicates(patient.identity, patient.id);
  ctx.step('Recherche de doublons (index aveugles + similarité)', dups.length ? `${dups.length} candidat(s)` : 'aucun doublon suspecté');
  for (const d of dups) {
    createTask({
      kind: 'doublon', role: 'identitovigilance', priority: d.score >= 0.95 ? 'haute' : 'normale',
      title: `Doublon potentiel : ${displayName(patient.identity)} (${patient.ipp}) ↔ ${d.patient.ipp}`,
      detail: `Score ${Math.round(d.score * 100)} % — ${d.reasons.join(', ')}`, patientId: patient.id, ref: [patient.id, d.patient.id].sort().join(':'), by: ctx.actor,
    });
    ctx.step('Tâche créée pour la cellule d\'identitovigilance', `${d.patient.ipp} (${Math.round(d.score * 100)} %)`);
  }
  hl7(p.id && patient.createdAt === patient.updatedAt ? 'ADT^A28' : 'ADT^A31', `identité ${patient.ipp} (${patient.status})`, patient.id);
  ctx.step('Propagation de l\'identité aux applications existantes', 'message HL7 v2 IHE PAM émis');
});

/* Rights and billing pre-check agent. */
on('coverage.checked', 'Agent pré-contrôle des droits', (p: { patientId: string }, ctx) => {
  const c = getCoverage(p.patientId);
  if (!c) return;
  ctx.step('Contrôle des droits AMO/AMC et des données de facturation', `${c.findings.length} constat(s), statut ${c.status}`);
  closeTasks('droits', p.patientId, ctx.actor);
  const blocking = c.findings.filter((f) => f.level !== 'info');
  if (blocking.length) {
    createTask({ kind: 'droits', role: 'accueil', priority: c.status === 'bloquant' ? 'haute' : 'normale', title: `Dossier administratif à compléter (${blocking.length})`, detail: blocking.map((f) => `• ${f.message} ${f.action}`).join('\n'), patientId: p.patientId, ref: p.patientId, by: ctx.actor });
    ctx.step('Tâche bureau des entrées', 'à compléter avant facturation');
  }
});

/* Admission agent. */
on('encounter.created', 'Agent admission', (p: { id: string }, ctx) => {
  const e = getEncounter(p.id)!;
  const patient = getPatient(e.patientId)!;
  const docId = generateDocument('etiquettes', e.patientId, e.id, { id: 'workflow', name: 'Plateforme' });
  countReuse('etiquettes');
  ctx.step('Étiquettes patient générées depuis l\'identité', docId.slice(0, 8));
  if (e.kind === 'urgence') {
    createTask({ kind: 'tri', role: 'ioa', priority: 'haute', title: `Tri IOA : ${displayName(patient.identity)}`, detail: `Motif : ${e.data.reason}`, patientId: e.patientId, encounterId: e.id, ref: e.id, by: ctx.actor });
    ctx.step('Tâche de tri créée pour l\'IOA', 'priorité haute');
  }
  if (!getCoverage(e.patientId)) {
    createTask({ kind: 'droits', role: 'accueil', priority: 'normale', title: `Droits non vérifiés : ${displayName(patient.identity)}`, detail: 'Lire la carte Vitale ou interroger CDRi.', patientId: e.patientId, ref: e.patientId, by: ctx.actor });
    ctx.step('Droits non vérifiés', 'tâche bureau des entrées');
  }
  hl7('ADT^A01', `admission ${patient.ipp} en ${e.unit}`, e.id);
  ctx.step('Mouvement transmis aux applications existantes', 'HL7 v2 ADT^A01');
});

on('encounter.triaged', 'Agent orientation post-tri', (p: { id: string }, ctx) => {
  const e = getEncounter(p.id)!;
  closeTasks('tri', e.id, ctx.actor);
  ctx.step('Tâche de tri clôturée', `FRENCH ${e.triageLevel}`);
  if (['1', '2'].includes(e.triageLevel ?? '')) {
    const patient = getPatient(e.patientId)!;
    createTask({ kind: 'prise_en_charge', role: 'medecin', priority: 'urgente', title: `Tri ${e.triageLevel} : ${displayName(patient.identity)} à voir immédiatement`, detail: e.data.reason, patientId: e.patientId, encounterId: e.id, ref: e.id, by: ctx.actor });
    ctx.step('Alerte médecin', 'tâche urgente');
  }
});

/* Discharge preparation agent: the whole discharge pack, pre-filled, ready for validation. */
on('encounter.discharge_planned', 'Agent préparation de sortie', async (p: { id: string; author: { id: string; name: string; rpps?: string | null } }, ctx) => {
  const e = getEncounter(p.id)!;
  const patient = getPatient(e.patientId)!;
  const plan = e.data.dischargePlan!;
  const docs = all<{ template: string }>("SELECT template FROM documents WHERE encounter_id = ? AND status != 'remplace'", e.id).map((d) => d.template);

  if (!docs.includes('bulletin_situation')) {
    generateDocument('bulletin_situation', e.patientId, e.id, p.author); countReuse('bulletin_situation');
    ctx.step('Bulletin de situation', 'généré (aucune ressaisie)');
  }
  if (!docs.includes('lettre_liaison')) {
    const items = listClinical(e.patientId, e.id);
    const { synthesis, sources, mode } = await draftDischargeSynthesis(patient, e, items);
    const id = generateDocument('lettre_liaison', e.patientId, e.id, p.author, { synthesis, sources });
    countReuse('lettre_liaison');
    ctx.step('Lettre de liaison : brouillon', `${mode === 'ia' ? 'synthèse Mistral' : 'mode dégradé'} — ${synthesis.paragraphs.length} paragraphe(s), ${synthesis.warnings.length} alerte(s)`);
    createTask({ kind: 'validation_lettre', role: 'medecin', priority: 'haute', title: `Valider la lettre de liaison : ${displayName(patient.identity)}`, detail: `Sortie prévue le ${new Date(plan.plannedAt).toLocaleString('fr-FR')}. À remettre le jour de la sortie.${synthesis.warnings.length ? `\nAlertes : ${synthesis.warnings.join(' ')}` : ''}`, patientId: e.patientId, encounterId: e.id, ref: id, by: ctx.actor });
  }
  if (!docs.includes('ordonnance_sortie') && listClinical(e.patientId, e.id).some((i) => i.kind === 'traitement' && i.data.context === 'sortie')) {
    generateDocument('ordonnance_sortie', e.patientId, e.id, p.author); countReuse('ordonnance_sortie');
    ctx.step('Ordonnance de sortie', 'reprise des prescriptions structurées, à signer');
  }
  if (plan.transport?.needed && !docs.includes('transport')) {
    const id = generateDocument('transport', e.patientId, e.id, p.author); countReuse('transport');
    ctx.step('Prescription de transport', 'pré-remplie, à signer : la commande part ensuite sur la plateforme');
    createTask({ kind: 'transport', role: 'medecin', unit: e.unit, priority: 'normale', title: `Signer la prescription de transport (${plan.transport.mode}) : ${displayName(patient.identity)}`, detail: `Sortie le ${new Date(plan.plannedAt).toLocaleString('fr-FR')}. Après signature, la commande est transmise au transporteur désigné à tour de rôle.`, patientId: e.patientId, encounterId: e.id, ref: id, by: ctx.actor });
  }
  if ((plan.workStop?.needed || e.data.workAccident) && !docs.includes('arret_travail')) {
    generateDocument('arret_travail', e.patientId, e.id, p.author); countReuse('arret_travail');
    ctx.step('Arrêt de travail', 'pré-rempli, à signer');
  }
  if (plan.destination === 'smr' && !docs.includes('demande_smr')) {
    generateDocument('demande_smr', e.patientId, e.id, p.author); countReuse('demande_smr');
    ctx.step('Demande d\'admission SMR', 'pré-remplie');
  }
  if (!patient.identity.gp) {
    createTask({ kind: 'medecin_traitant', role: 'secretaire', title: `Médecin traitant inconnu : ${displayName(patient.identity)}`, detail: 'Le demander au patient pour adresser la lettre de liaison.', patientId: e.patientId, ref: e.patientId, by: ctx.actor });
    ctx.step('Médecin traitant manquant', 'tâche secrétariat');
  }
});

on('encounter.discharged', 'Agent clôture de séjour', (p: { id: string }, ctx) => {
  const e = getEncounter(p.id)!;
  const patient = getPatient(e.patientId)!;
  const letter = get<{ id: string; status: string }>("SELECT id, status FROM documents WHERE encounter_id = ? AND template = 'lettre_liaison' ORDER BY created_at DESC LIMIT 1", e.id);
  if (!letter || letter.status === 'brouillon') {
    createTask({ kind: 'lettre_manquante', role: 'medecin', priority: 'urgente', title: `Lettre de liaison non remise le jour de la sortie : ${displayName(patient.identity)}`, detail: 'Obligation de remise le jour de la sortie (art. R1112-1-2 CSP), indicateur qualité HAS.', patientId: e.patientId, encounterId: e.id, ref: e.id, by: ctx.actor });
    ctx.step('Contrôle lettre de liaison', 'non validée au moment de la sortie : alerte');
  } else ctx.step('Contrôle lettre de liaison', 'remise le jour de la sortie');
  hl7('ADT^A03', `sortie ${patient.ipp}`, e.id);
  ctx.step('Sortie transmise aux applications existantes', 'HL7 v2 ADT^A03');
});

/* Sending agent: validated discharge letters go out by MSSanté and to the DMP. */
on('document.validated', 'Agent envoi sécurisé', (p: { id: string; userId?: string }, ctx) => {
  const doc = getDocument(p.id);
  if (!doc) return;
  closeTasks('validation_lettre', doc.id, ctx.actor);
  closeTasks('transport', doc.id, ctx.actor);
  if (doc.template === 'transport' && doc.encounterId) {
    const e = getEncounter(doc.encounterId);
    const u = p.userId ? get<{ id: string; display_name: string; rpps: string | null }>('SELECT id, display_name, rpps FROM users WHERE id = ?', p.userId) : undefined;
    const t = e?.data.dischargePlan?.transport;
    if (e && u && t?.needed && t.mode !== 'aucun' && !get("SELECT 1 FROM transport_orders WHERE encounter_id = ? AND status != 'annulee'", e.id)) {
      try {
        prescribeTransport(e.id, { mode: t.mode, seated: t.seated, reason: t.reason }, u);
        ctx.step('Prescription électronique de transport', `transmise (SPEI), RPPS ${u.rpps} repris de l'identification du prescripteur`);
        ctx.step('Commande', 'tâche au secrétariat : une commande sur la plateforme, sans appels');
      } catch (err) { ctx.step('Prescription électronique de transport', err instanceof Error ? err.message : String(err)); }
    }
    return;
  }
  if (doc.template === 'demande_had') {
    sendMssante('coordination@had-demo.mssante.fr', `Demande d'HAD — dossier complet`, doc.id);
    ctx.step('MSSanté', 'dossier HAD envoyé en un seul envoi à l\'équipe de coordination');
    markSent(doc.id);
    return;
  }
  if (doc.template !== 'lettre_liaison') return;
  const patient = getPatient(doc.patientId)!;
  const gp = patient.identity.gp;
  if (gp?.mssante) { sendMssante(gp.mssante, `Lettre de liaison — ${patient.ipp}`, doc.id); ctx.step('MSSanté', `envoyée au médecin traitant (${gp.mssante})`); }
  else ctx.step('MSSanté', 'pas d\'adresse MSSanté du médecin traitant : copie papier remise au patient');
  if (patient.status === 'qualifiee') { feedDmp(`Lettre de liaison (${patient.ipp})`, doc.id); ctx.step('DMP / Mon espace santé', 'document versé (INS qualifiée)'); }
  else ctx.step('DMP / Mon espace santé', `non alimenté : identité ${patient.status}, INS non qualifiée`);
  markSent(doc.id);
});
