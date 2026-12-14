import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson, sha256 } from '../crypto/envelope.ts';
import { config } from '../config.ts';
import { displayName, firstGivenName, getPatient, type Patient } from './identity.ts';
import { getEncounter, listClinical, type ClinicalItem, type Encounter } from './encounters.ts';
import { getCoverage } from './coverage.ts';
import { formatNir } from './nir.ts';

/**
 * Document generation. Documents are *views* of the record: identity, insurance, GP and stay
 * data are pulled from the single record, so nothing is typed twice and nothing can diverge
 * between two papers. Clinical documents stay drafts until a physician validates them.
 */
export type Synthesis = {
  paragraphs: { text: string; sources: string[] }[];
  followUp: string[];
  vigilance: string[];
  generatedBy: string;
  warnings: string[];
};
type Ctx = { patient: Patient; encounter: Encounter | null; items: ClinicalItem[]; author: { name: string; rpps?: string | null }; synthesis?: Synthesis };
type Template = { id: string; title: string; category: 'administratif' | 'clinique'; validation: boolean; description: string; available: (c: Ctx) => boolean; body: (c: Ctx) => string };

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
const d = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR') : '—');
const dt = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const STATUS_LABEL: Record<string, string> = { provisoire: 'Identité provisoire', recuperee: 'Identité récupérée', validee: 'Identité validée', qualifiee: 'Identité qualifiée' };
const DEST_LABEL: Record<string, string> = { domicile: 'Retour à domicile', transfert_mco: 'Transfert en court séjour', smr: 'Soins médicaux et de réadaptation (SMR)', ehpad: 'Retour en EHPAD', had: 'Hospitalisation à domicile (HAD)', autre: 'Autre' };

function identityBlock(p: Patient, withIns = true) {
  const i = p.identity;
  return `<table class="kv">
    <tr><th>Nom de naissance</th><td>${esc(i.birthName)}</td><th>Nom utilisé</th><td>${esc(i.usedName || i.birthName)}</td></tr>
    <tr><th>Prénom(s) de naissance</th><td>${esc(i.givenNames)}</td><th>Prénom utilisé</th><td>${esc(i.usedGivenName || firstGivenName(i))}</td></tr>
    <tr><th>Sexe</th><td>${esc(i.sex)}</td><th>Date de naissance</th><td>${d(i.birthDate)}</td></tr>
    ${withIns ? `<tr><th>Matricule INS</th><td>${i.ins ? `${esc(formatNir(i.ins.matricule))} <small>(OID ${esc(i.ins.oid)})</small>` : '—'}</td><th>Statut</th><td>${esc(STATUS_LABEL[p.status])}</td></tr>` : ''}
    <tr><th>IPP</th><td>${esc(p.ipp)}</td><th>Adresse</th><td>${i.address ? `${esc(i.address.line)}, ${esc(i.address.postalCode)} ${esc(i.address.city)}` : '—'}</td></tr>
  </table>`;
}

const items = (c: Ctx, kind: string) => c.items.filter((x) => x.kind === kind);

const TEMPLATES: Template[] = [
  {
    id: 'etiquettes', title: 'Planche d\'étiquettes patient', category: 'administratif', validation: false,
    description: 'Étiquettes d\'identification (prélèvements, dossiers) avec statut INS.',
    available: () => true,
    body: (c) => {
      const i = c.patient.identity;
      const label = `<div class="label"><b>${esc((i.usedName || i.birthName).toUpperCase())}</b> ${esc(i.usedGivenName || firstGivenName(i))}<br>
        Né(e) ${esc(i.birthName.toUpperCase())} · ${esc(i.sex)} · ${d(i.birthDate)}<br>
        ${esc(c.patient.ipp)}${i.ins && c.patient.status === 'qualifiee' ? ` · INS ${esc(i.ins.matricule)}` : ''}<br><small>${esc(STATUS_LABEL[c.patient.status])}</small></div>`;
      return `<div class="labels">${label.repeat(12)}</div>`;
    },
  },
  {
    id: 'bulletin_situation', title: 'Bulletin de situation', category: 'administratif', validation: false,
    description: 'Attestation de présence / d\'hospitalisation (employeur, CPAM, mutuelle).',
    available: (c) => Boolean(c.encounter),
    body: (c) => {
      const e = c.encounter!;
      return `<h2>Bulletin de situation</h2>
        <p>Le Directeur du ${esc(config.hospital.name)} (FINESS ${esc(config.hospital.finess)}) certifie que :</p>
        ${identityBlock(c.patient, false)}
        <p>est ${e.status === 'sorti' ? 'sorti(e)' : 'présent(e)'} dans l'établissement : ${esc(e.kind === 'urgence' ? 'passage aux urgences' : 'hospitalisation')}
        du <b>${dt(e.arrivalAt)}</b>${e.dischargedAt ? ` au <b>${dt(e.dischargedAt)}</b>` : ' (séjour en cours)'}.</p>
        <p>Service : ${esc(e.unit)}. Ce document ne comporte aucune information médicale.</p>`;
    },
  },
  {
    id: 'personne_confiance', title: 'Désignation de la personne de confiance', category: 'administratif', validation: false,
    description: 'Formulaire pré-rempli (art. L1111-6 du Code de la santé publique), à signer par le patient.',
    available: () => true,
    body: (c) => {
      const t = c.patient.identity.trustedPerson;
      return `<h2>Désignation de la personne de confiance</h2><p class="ref">Article L1111-6 du Code de la santé publique</p>
        ${identityBlock(c.patient, false)}
        <p>Je désigne comme personne de confiance :</p>
        <table class="kv"><tr><th>Nom et prénom</th><td>${esc(t?.name ?? '')}</td></tr><tr><th>Lien</th><td>${esc(t?.relation ?? '')}</td></tr><tr><th>Téléphone</th><td>${esc(t?.phone ?? '')}</td></tr></table>
        <p>Cette désignation vaut pour la durée de mon hospitalisation, sauf révocation.</p>
        <div class="sign"><div>Signature du patient</div><div>Signature de la personne de confiance</div></div>`;
    },
  },
  {
    id: 'lettre_liaison', title: 'Lettre de liaison de sortie', category: 'clinique', validation: true,
    description: 'Remise le jour de la sortie (art. R1112-1-2 CSP). Synthèse rédigée par l\'IA, à valider par le médecin.',
    available: (c) => Boolean(c.encounter),
    body: (c) => {
      const e = c.encounter!;
      const i = c.patient.identity;
      const plan = e.data.dischargePlan;
      const allergies = items(c, 'allergie');
      const meds = items(c, 'traitement').filter((m) => m.data.context === 'sortie');
      const changed = items(c, 'traitement').filter((m) => m.data.change);
      const dx = items(c, 'diagnostic');
      const s = c.synthesis;
      return `<h2>Lettre de liaison de sortie</h2>
        <p><b>Destinataire :</b> ${esc(i.gp?.name ?? 'Médecin traitant non renseigné')}${i.gp?.mssante ? ` — ${esc(i.gp.mssante)}` : ''}<br>
        <b>Copie :</b> patient${i.ins && c.patient.status === 'qualifiee' ? ', DMP / Mon espace santé' : ''}</p>
        ${identityBlock(c.patient)}
        <h3>Séjour</h3>
        <p>${esc(e.kind === 'urgence' ? 'Passage aux urgences' : 'Hospitalisation')} du ${dt(e.arrivalAt)} au ${dt(e.dischargedAt ?? plan?.plannedAt)} — service ${esc(e.unit)}.<br>
        Motif : ${esc(e.data.reason)}${e.data.triage ? ` · tri FRENCH ${esc(e.data.triage.level)}` : ''}</p>
        <h3>Diagnostic(s)</h3>${dx.length ? `<ul>${dx.map((x) => `<li>${esc(x.data.label)}</li>`).join('')}</ul>` : '<p>—</p>'}
        <h3>Synthèse du séjour</h3>
        ${s ? s.paragraphs.map((p) => `<p>${esc(p.text)} ${p.sources.map((src) => `<sup class="src">[${esc(src)}]</sup>`).join('')}</p>`).join('') : '<p class="todo">Synthèse à rédiger.</p>'}
        <h3>Allergies et intolérances</h3>${allergies.length ? `<ul>${allergies.map((a) => `<li><b>${esc(a.data.substance)}</b> — ${esc(a.data.reaction ?? '')}</li>`).join('')}</ul>` : '<p>Aucune allergie connue.</p>'}
        <h3>Traitement de sortie</h3>${meds.length ? `<table class="grid"><tr><th>Médicament</th><th>Posologie</th><th>Durée</th></tr>${meds.map((m) => `<tr><td>${esc(m.data.name)}</td><td>${esc(m.data.dose)}</td><td>${esc(m.data.duration ?? '')}</td></tr>`).join('')}</table>` : '<p>Pas de traitement de sortie.</p>'}
        ${changed.length ? `<h3>Modifications du traitement habituel</h3><ul>${changed.map((m) => `<li>${esc(m.data.name)} : ${esc(m.data.change)}</li>`).join('')}</ul>` : ''}
        <h3>Suites à donner</h3>
        <p>Mode de sortie : ${esc(plan ? DEST_LABEL[plan.destination] : '—')}${plan?.destinationDetail ? ` (${esc(plan.destinationDetail)})` : ''}</p>
        ${s?.followUp.length ? `<ul>${s.followUp.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : plan?.followUp ? `<p>${esc(plan.followUp)}</p>` : ''}
        ${s?.vigilance.length ? `<h3>Points de vigilance</h3><ul>${s.vigilance.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
        <p class="sig">Dr ${esc(c.author.name)}${c.author.rpps ? ` — RPPS ${esc(c.author.rpps)}` : ''}</p>
        ${s ? `<p class="ai">Synthèse préparée par ${esc(s.generatedBy)} à partir des notes citées, relue et validée par le médecin signataire. Identité, allergies et traitements proviennent des données structurées du dossier, jamais de l'IA.</p>` : ''}`;
    },
  },
  {
    id: 'transport', title: 'Prescription médicale de transport (données pré-remplies)', category: 'clinique', validation: true,
    description: 'Données prêtes pour le CERFA n° 11574 ou la prescription en ligne. Signature du prescripteur requise.',
    available: (c) => Boolean(c.encounter?.data.dischargePlan?.transport?.needed),
    body: (c) => {
      const e = c.encounter!;
      const t = e.data.dischargePlan!.transport!;
      const cov = getCoverage(c.patient.id)?.coverage;
      return `<h2>Prescription médicale de transport</h2><p class="ref">Données pré-remplies pour le formulaire CERFA n° 11574 — modèle de démonstration</p>
        ${identityBlock(c.patient)}
        <table class="kv">
          <tr><th>N° d'immatriculation</th><td>${c.patient.identity.ins ? esc(formatNir(c.patient.identity.ins.matricule)) : '—'}</td><th>Organisme</th><td>${esc(cov?.amo?.caisse ?? '—')}</td></tr>
          <tr><th>Mode de transport</th><td>${esc({ ambulance: 'Ambulance', vsl: 'Véhicule sanitaire léger (VSL)', taxi_conventionne: 'Taxi conventionné', aucun: 'Aucun' }[t.mode])}</td><th>Position</th><td>${t.seated === false ? 'Allongée' : 'Assise'}</td></tr>
          <tr><th>Trajet</th><td colspan="3">${esc(config.hospital.name)} → ${esc(e.data.dischargePlan!.destination === 'domicile' && c.patient.identity.address ? `${c.patient.identity.address.line}, ${c.patient.identity.address.postalCode} ${c.patient.identity.address.city}` : e.data.dischargePlan!.destinationDetail ?? DEST_LABEL[e.data.dischargePlan!.destination])}</td></tr>
          <tr><th>Date</th><td>${d(e.data.dischargePlan!.plannedAt)}</td><th>En rapport avec une ALD</th><td>${cov?.amo?.ald ? 'À préciser par le prescripteur' : 'Non'}</td></tr>
          <tr><th>Justification</th><td colspan="3">${esc(t.reason ?? '')}</td></tr>
        </table>
        <p class="sig">Prescripteur : Dr ${esc(c.author.name)}${c.author.rpps ? ` — RPPS ${esc(c.author.rpps)}` : ''}</p>`;
    },
  },
  {
    id: 'arret_travail', title: 'Avis d\'arrêt de travail (données pré-remplies)', category: 'clinique', validation: true,
    description: 'Données prêtes pour l\'arrêt de travail dématérialisé ou le CERFA ; certificat d\'accident du travail si applicable.',
    available: (c) => Boolean(c.encounter?.data.dischargePlan?.workStop?.needed || c.encounter?.data.workAccident),
    body: (c) => {
      const e = c.encounter!;
      const w = e.data.dischargePlan?.workStop;
      const start = e.dischargedAt ?? e.data.dischargePlan?.plannedAt ?? now();
      const end = new Date(Date.parse(start) + ((w?.days ?? 1) - 1) * 86_400_000).toISOString();
      return `<h2>${e.data.workAccident ? 'Certificat médical initial — accident du travail' : 'Avis d\'arrêt de travail'}</h2>
        <p class="ref">Données pré-remplies — modèle de démonstration</p>
        ${identityBlock(c.patient)}
        <table class="kv">
          <tr><th>Employeur</th><td>${esc(c.patient.identity.employer ?? '—')}</td><th>Profession</th><td>${esc(c.patient.identity.occupation ?? '—')}</td></tr>
          <tr><th>Arrêt</th><td>du ${d(start)} au ${d(end)} inclus (${w?.days ?? 1} jour(s))</td><th>Sorties</th><td>À préciser par le prescripteur</td></tr>
          ${e.data.workAccident ? `<tr><th>Date de l'accident</th><td>${d(e.data.workAccident.date)}</td><th>Circonstances</th><td>${esc(e.data.workAccident.circumstances)}</td></tr>` : ''}
        </table>
        <p class="sig">Dr ${esc(c.author.name)}${c.author.rpps ? ` — RPPS ${esc(c.author.rpps)}` : ''}</p>`;
    },
  },
  {
    id: 'demande_smr', title: 'Demande d\'admission en SMR (données pré-remplies)', category: 'clinique', validation: true,
    description: 'Dossier de demande de soins de suite pré-rempli (à transmettre via ViaTrajectoire).',
    available: (c) => c.encounter?.data.dischargePlan?.destination === 'smr',
    body: (c) => {
      const e = c.encounter!;
      const t = c.patient.identity.trustedPerson;
      return `<h2>Demande d'admission en soins médicaux et de réadaptation</h2><p class="ref">Volet administratif et médical pré-rempli — à transmettre via ViaTrajectoire</p>
        ${identityBlock(c.patient)}
        <table class="kv">
          <tr><th>Médecin traitant</th><td>${esc(c.patient.identity.gp?.name ?? '—')}</td><th>Personne de confiance</th><td>${esc(t ? `${t.name} (${t.relation}) ${t.phone}` : '—')}</td></tr>
          <tr><th>Motif d'hospitalisation</th><td colspan="3">${esc(e.data.reason)}</td></tr>
          <tr><th>Diagnostics</th><td colspan="3">${items(c, 'diagnostic').map((x) => esc(x.data.label)).join(' ; ') || '—'}</td></tr>
          <tr><th>Allergies</th><td colspan="3">${items(c, 'allergie').map((x) => esc(x.data.substance)).join(', ') || 'Aucune connue'}</td></tr>
          <tr><th>Date de sortie souhaitée</th><td>${d(e.data.dischargePlan?.plannedAt)}</td><th>Établissement souhaité</th><td>${esc(e.data.dischargePlan?.destinationDetail ?? '—')}</td></tr>
        </table>`;
    },
  },
  {
    id: 'ordonnance_sortie', title: 'Ordonnance de sortie', category: 'clinique', validation: true,
    description: 'Traitement de sortie repris tel quel des prescriptions structurées (aucune recopie), à signer par le prescripteur.',
    available: (c) => items(c, 'traitement').some((m) => m.data.context === 'sortie'),
    body: (c) => {
      const meds = items(c, 'traitement').filter((m) => m.data.context === 'sortie');
      const cov = getCoverage(c.patient.id)?.coverage;
      return `<h2>Ordonnance</h2>${cov?.amo?.ald ? '<p class="ref">Patient en ALD : le prescripteur répartit les lignes en rapport / sans rapport avec l\'affection de longue durée.</p>' : ''}
        ${identityBlock(c.patient)}
        <table class="grid"><tr><th>Médicament</th><th>Posologie</th><th>Durée</th></tr>${meds.map((m) => `<tr><td>${esc(m.data.name)}</td><td>${esc(m.data.dose)}</td><td>${esc(m.data.duration ?? '')}</td></tr>`).join('')}</table>
        <p class="sig">Dr ${esc(c.author.name)}${c.author.rpps ? ` — RPPS ${esc(c.author.rpps)}` : ''}<br>Le ${d(now())}</p>`;
    },
  },
  {
    id: 'demande_had', title: 'Demande d\'hospitalisation à domicile (dossier complet)', category: 'clinique', validation: true,
    description: 'Dossier HAD assemblé depuis le dossier : prescriptions, notes, résultats, allergies, coordonnées. Envoyé par MSSanté à l\'HAD après validation.',
    available: (c) => Boolean(c.encounter && c.encounter.kind !== 'urgence'),
    body: (c) => {
      const e = c.encounter!;
      const i = c.patient.identity;
      const notes = items(c, 'note').slice(-3);
      return `<h2>Demande d'admission en HAD</h2><p class="ref">Dossier assemblé automatiquement (modèle de la filière HAD du CHU de Nantes : prescriptions, compte rendu et fiches de liaison dans un seul envoi)</p>
        ${identityBlock(c.patient)}
        <table class="kv">
          <tr><th>Médecin traitant</th><td>${esc(i.gp?.name ?? '—')}</td><th>Personne de confiance</th><td>${esc(i.trustedPerson ? `${i.trustedPerson.name} (${i.trustedPerson.relation}) ${i.trustedPerson.phone}` : '—')}</td></tr>
          <tr><th>Service demandeur</th><td>${esc(e.unit)}</td><th>Motif d'hospitalisation</th><td>${esc(e.data.reason)}</td></tr>
          <tr><th>Diagnostics</th><td colspan="3">${items(c, 'diagnostic').map((x) => esc(x.data.label)).join(' ; ') || '—'}</td></tr>
          <tr><th>Allergies</th><td colspan="3">${items(c, 'allergie').map((x) => esc(x.data.substance)).join(', ') || 'Aucune connue'}</td></tr>
        </table>
        <h3>Prescriptions en cours</h3>${items(c, 'traitement').length ? `<table class="grid"><tr><th>Médicament</th><th>Posologie</th><th>Durée</th></tr>${items(c, 'traitement').map((m) => `<tr><td>${esc(m.data.name)}</td><td>${esc(m.data.dose)}</td><td>${esc(m.data.duration ?? '')}</td></tr>`).join('')}</table>` : '<p>—</p>'}
        <h3>Derniers résultats</h3>${items(c, 'resultat').length ? `<ul>${items(c, 'resultat').slice(-5).map((r) => `<li>${esc(r.data.label)} : ${esc(r.data.value)} (${d(r.createdAt)})</li>`).join('')}</ul>` : '<p>—</p>'}
        <h3>Synthèse clinique (dernières notes)</h3>${notes.map((n) => `<p><b>${esc(n.data.title ?? 'Note')}</b> (${d(n.createdAt)}) : ${esc(n.data.text)}</p>`).join('') || '<p>—</p>'}
        <p class="sig">Médecin prescripteur de l'HAD : Dr ${esc(c.author.name)}${c.author.rpps ? ` — RPPS ${esc(c.author.rpps)}` : ''}</p>`;
    },
  },
];

export function templatesFor(patientId: string, encounterId: string | null) {
  const patient = getPatient(patientId)!;
  const encounter = encounterId ? getEncounter(encounterId) : null;
  const ctx: Ctx = { patient, encounter, items: listClinical(patientId, encounterId ?? undefined), author: { name: '' } };
  return TEMPLATES.map((t) => ({ id: t.id, title: t.title, category: t.category, validation: t.validation, description: t.description, available: t.available(ctx) }));
}

function wrap(title: string, inner: string, docId: string, status: string) {
  return `<article class="doc" data-doc="${esc(docId)}">
    <header class="doc-head"><div><b>${esc(config.hospital.name)}</b><br>${esc(config.hospital.address)} · ${esc(config.hospital.phone)}<br>FINESS ${esc(config.hospital.finess)}</div>
    <div class="doc-meta">${esc(title)}<br>Édité le ${dt(now())}${status === 'brouillon' ? '<br><span class="draft">BROUILLON — non validé</span>' : ''}</div></header>
    ${inner}
    <footer class="doc-foot">Document généré depuis le dossier unique : aucune donnée ressaisie. Réf. ${esc(docId.slice(0, 8))}</footer></article>`;
}

export type DocContent = { html: string; synthesis?: Synthesis; sources?: { id: string; label: string; text: string }[]; inner?: string; data?: unknown };
const daad = (id: string) => `documents|${id}|content`;

export function renderDocument(templateId: string, patientId: string, encounterId: string | null, author: { id: string; name: string; rpps?: string | null }, docId: string, status: string, synthesis?: Synthesis) {
  const t = TEMPLATES.find((x) => x.id === templateId);
  if (!t) throw new Error('Modèle inconnu');
  const patient = getPatient(patientId);
  if (!patient) throw new Error('Patient introuvable');
  const encounter = encounterId ? getEncounter(encounterId) : null;
  const ctx: Ctx = { patient, encounter, items: listClinical(patientId, encounterId ?? undefined), author, synthesis };
  if (!t.available(ctx)) throw new Error(`Document « ${t.title} » non applicable à ce séjour`);
  return { template: t, html: wrap(t.title, t.body(ctx), docId, status) };
}

export function generateDocument(templateId: string, patientId: string, encounterId: string | null, author: { id: string; name: string; rpps?: string | null }, extra?: { synthesis?: Synthesis; sources?: DocContent['sources'] }) {
  const id = crypto.randomUUID();
  const t = TEMPLATES.find((x) => x.id === templateId);
  if (!t) throw new Error('Modèle inconnu');
  const status = t.validation ? 'brouillon' : 'valide';
  const { html } = renderDocument(templateId, patientId, encounterId, author, id, status, extra?.synthesis);
  const content: DocContent = { html, synthesis: extra?.synthesis, sources: extra?.sources };
  run(
    `INSERT INTO documents(id, patient_id, encounter_id, template, title, status, content_enc, content_hash, ai_assisted, created_by, created_at, validated_by, validated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, patientId, encounterId, templateId, t.title, status, sealJson(content, daad(id)), sha256(html), extra?.synthesis ? 1 : 0, author.id, now(),
    status === 'valide' ? 'automatique' : null, status === 'valide' ? now() : null,
  );
  return id;
}

export function getDocument(id: string) {
  const r = get<any>('SELECT * FROM documents WHERE id = ?', id);
  if (!r) return null;
  const content = openJson<DocContent>(r.content_enc, daad(id));
  return { id: r.id, patientId: r.patient_id, encounterId: r.encounter_id, template: r.template, title: r.title, status: r.status, aiAssisted: Boolean(r.ai_assisted), createdBy: r.created_by, createdAt: r.created_at, validatedBy: r.validated_by, validatedAt: r.validated_at, version: r.version, hash: r.content_hash, integrity: sha256(content.html) === r.content_hash, content };
}

export function listDocuments(patientId: string) {
  return all<any>('SELECT id, encounter_id, template, title, status, ai_assisted, created_at, validated_at, version FROM documents WHERE patient_id = ? ORDER BY created_at DESC', patientId);
}

export function updateSynthesis(id: string, synthesis: Synthesis, author: { id: string; name: string; rpps?: string | null }) {
  const doc = getDocument(id);
  if (!doc) throw new Error('Document introuvable');
  if (doc.status !== 'brouillon') throw new Error('Document déjà validé : créer une nouvelle version');
  const { html } = renderDocument(doc.template, doc.patientId, doc.encounterId, author, id, 'brouillon', synthesis);
  const content: DocContent = { ...doc.content, html, synthesis };
  run('UPDATE documents SET content_enc = ?, content_hash = ?, version = version + 1 WHERE id = ?', sealJson(content, daad(id)), sha256(html), id);
}

/**
 * Stores a document built by a domain module (birth set, RCP/PPS, reconciliation…) from structured
 * data. Same envelope, header, footer and integrity hash as the record templates.
 */
export function storeDocument(x: { patientId: string; encounterId: string | null; template: string; title: string; inner: string; status: 'brouillon' | 'valide'; author: { id: string; name: string }; data?: unknown }) {
  const id = crypto.randomUUID();
  const html = wrap(x.title, x.inner, id, x.status);
  const content: DocContent = { html, inner: x.inner, data: x.data };
  run(
    `INSERT INTO documents(id, patient_id, encounter_id, template, title, status, content_enc, content_hash, ai_assisted, created_by, created_at, validated_by, validated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, x.patientId, x.encounterId, x.template, x.title, x.status, sealJson(content, daad(id)), sha256(html), 0, x.author.id, now(),
    x.status === 'valide' ? x.author.id : null, x.status === 'valide' ? now() : null,
  );
  return id;
}

export function validateDocument(id: string, user: { id: string; name: string; rpps?: string | null }) {
  const doc = getDocument(id);
  if (!doc) throw new Error('Document introuvable');
  if (doc.status !== 'brouillon') throw new Error('Document déjà validé');
  if (doc.content.inner !== undefined) {
    const html = wrap(doc.title, doc.content.inner, id, 'valide');
    run("UPDATE documents SET status = 'valide', content_enc = ?, content_hash = ?, validated_by = ?, validated_at = ? WHERE id = ?", sealJson({ ...doc.content, html }, daad(id)), sha256(html), user.id, now(), id);
    return;
  }
  const { html } = renderDocument(doc.template, doc.patientId, doc.encounterId, user, id, 'valide', doc.content.synthesis);
  const content: DocContent = { ...doc.content, html };
  run("UPDATE documents SET status = 'valide', content_enc = ?, content_hash = ?, validated_by = ?, validated_at = ? WHERE id = ?", sealJson(content, daad(id)), sha256(html), user.id, now(), id);
}

export function markSent(id: string) {
  run("UPDATE documents SET status = 'envoye' WHERE id = ?", id);
}

export { displayName, esc, d as fmtD, dt as fmtDT, identityBlock };
