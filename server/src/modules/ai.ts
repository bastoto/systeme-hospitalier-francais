import { config } from '../config.ts';
import { firstGivenName, type Patient } from './identity.ts';
import type { ClinicalItem, Encounter } from './encounters.ts';
import type { Synthesis } from './documents.ts';

/**
 * Sovereign AI layer. Mistral models run inside the hospital behind an OpenAI-compatible
 * endpoint (vLLM, Ollama, llama.cpp or Mistral's on-premise offer). Defence in depth:
 *   1. direct identifiers are pseudonymised before any prompt, even to a local model;
 *   2. outputs are machine-checked (sources cited, numbers and drugs traceable to the record);
 *   3. identity, allergies and medications are never generated: they come from structured data;
 *   4. a professional validates every AI-assisted document; without a model the platform falls
 *      back to a clearly labelled extractive mode instead of failing.
 */

let lastStatus: { ok: boolean; checkedAt: number; models?: string[]; error?: string } = { ok: false, checkedAt: 0 };

export async function aiStatus(force = false) {
  if (!force && Date.now() - lastStatus.checkedAt < 30_000) return { ...lastStatus, endpoint: config.mistral.baseUrl, model: config.mistral.model };
  try {
    const r = await fetch(`${config.mistral.baseUrl}/models`, { headers: authHeaders(), signal: AbortSignal.timeout(3000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = (await r.json()) as { data?: { id: string }[] };
    lastStatus = { ok: true, checkedAt: Date.now(), models: j.data?.map((m) => m.id) ?? [] };
  } catch (e) {
    lastStatus = { ok: false, checkedAt: Date.now(), error: e instanceof Error ? e.message : String(e) };
  }
  return { ...lastStatus, endpoint: config.mistral.baseUrl, model: config.mistral.model };
}

function authHeaders(): Record<string, string> {
  return config.mistral.apiKey ? { Authorization: `Bearer ${config.mistral.apiKey}` } : {};
}

export async function chatJson(system: string, user: string): Promise<unknown> {
  const r = await fetch(`${config.mistral.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({
      model: config.mistral.model, temperature: 0.1, response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(config.mistral.timeoutMs),
  });
  if (!r.ok) throw new Error(`Modèle indisponible (HTTP ${r.status})`);
  const j = (await r.json()) as { choices: { message: { content: string } }[] };
  const text = j.choices[0]?.message?.content ?? '';
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('Réponse du modèle non JSON');
  return JSON.parse(m[0]);
}

/* ---------- Pseudonymisation ---------- */

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function pseudonymizer(p: Patient) {
  const i = p.identity;
  const pairs: [string, string][] = [];
  const add = (v: string | undefined, token: string) => { if (v && v.trim().length > 1) pairs.push([v.trim(), token]); };
  add(i.birthName, '[NOM]'); add(i.usedName, '[NOM]');
  for (const g of i.givenNames.split(/\s+/)) add(g, '[PRENOM]');
  add(i.usedGivenName, '[PRENOM]');
  add(i.ins?.matricule, '[INS]'); add(p.ipp, '[IPP]'); add(i.phone, '[TEL]'); add(i.email, '[EMAIL]');
  add(i.address?.line, '[ADRESSE]'); add(i.address?.city, '[VILLE]');
  add(i.gp?.name, '[MEDECIN_TRAITANT]'); add(i.trustedPerson?.name, '[PERSONNE_CONFIANCE]');
  if (i.birthDate) { add(i.birthDate, '[DATE_NAISSANCE]'); add(i.birthDate.split('-').reverse().join('/'), '[DATE_NAISSANCE]'); }
  pairs.sort((a, b) => b[0].length - a[0].length);
  return {
    mask(text: string) {
      let t = text;
      for (const [v, tok] of pairs) t = t.replace(new RegExp(`\\b${escapeRe(v)}\\b`, 'giu'), tok);
      return t
        .replace(/\b[12378]\s?\d{2}\s?\d{2}\s?(?:\d{2}|2A|2B)\s?\d{3}\s?\d{3}(?:\s?\d{2})?\b/g, '[NUMERO]')
        .replace(/\b0[1-9](?:[ .-]?\d{2}){4}\b/g, '[TEL]')
        .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[EMAIL]');
    },
  };
}

/* ---------- Discharge letter synthesis agent ---------- */

const COMMON_DRUGS = ['paracetamol', 'paracétamol', 'ibuprofene', 'ibuprofène', 'amoxicilline', 'augmentin', 'tramadol', 'morphine', 'kardegic', 'aspirine', 'apixaban', 'rivaroxaban', 'warfarine', 'heparine', 'héparine', 'enoxaparine', 'énoxaparine', 'lovenox', 'furosemide', 'furosémide', 'bisoprolol', 'ramipril', 'amlodipine', 'metformine', 'insuline', 'atorvastatine', 'omeprazole', 'oméprazole', 'esomeprazole', 'ésoméprazole', 'prednisolone', 'prednisone', 'salbutamol', 'ceftriaxone', 'levothyroxine', 'lévothyroxine', 'diazepam', 'diazépam', 'zolpidem', 'clopidogrel', 'ketoprofene', 'kétoprofène', 'codeine', 'codéine', 'nefopam', 'néfopam'];

type Source = { id: string; label: string; text: string };

export function buildSources(enc: Encounter, items: ClinicalItem[]): Source[] {
  const src: Source[] = [];
  if (enc.data.triage) src.push({ id: 'T1', label: `Tri IOA (${new Date(enc.data.triage.at).toLocaleString('fr-FR')})`, text: `Motif : ${enc.data.reason}. Tri FRENCH ${enc.data.triage.level}. ${Object.entries(enc.data.triage.vitals ?? {}).map(([k, v]) => `${k} ${v}`).join(', ')}. ${enc.data.triage.note ?? ''}` });
  let n = 0, r = 0, dx = 0;
  for (const it of items) {
    if (it.kind === 'note') src.push({ id: `N${++n}`, label: `${it.data.title ?? 'Note'} — ${it.authorRole} (${new Date(it.createdAt).toLocaleString('fr-FR')})`, text: String(it.data.text ?? '') });
    if (it.kind === 'resultat') src.push({ id: `R${++r}`, label: `Résultat (${new Date(it.createdAt).toLocaleString('fr-FR')})`, text: `${it.data.label} : ${it.data.value}${it.data.comment ? ` — ${it.data.comment}` : ''}` });
    if (it.kind === 'diagnostic') src.push({ id: `D${++dx}`, label: 'Diagnostic', text: String(it.data.label) });
  }
  const plan = enc.data.dischargePlan;
  if (plan) src.push({ id: 'P1', label: 'Projet de sortie', text: `Destination : ${plan.destination}${plan.destinationDetail ? ` (${plan.destinationDetail})` : ''}. ${plan.followUp ?? ''}` });
  return src;
}

const SYSTEM = `Tu es un assistant de rédaction médicale d'un hôpital français. Tu rédiges la "synthèse du séjour" d'une lettre de liaison de sortie, en français, pour le médecin traitant.
Règles impératives :
- N'utilise QUE les informations des sources fournies. N'invente rien. Si une information manque, ne la mentionne pas.
- Chaque paragraphe cite ses sources par leurs identifiants (ex. "N1", "R2").
- Ne mentionne ni l'identité, ni les allergies, ni la liste des traitements : ils sont insérés automatiquement depuis les données structurées.
- Écris "le patient" ou "la patiente". Style médical, concis, 2 à 4 paragraphes.
Réponds uniquement en JSON : {"paragraphs":[{"text":"...","sources":["N1"]}],"followUp":["..."],"vigilance":["..."]}`;

function numbersIn(s: string) {
  return (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => x.replace(',', '.'));
}

export function checkSynthesis(s: Omit<Synthesis, 'warnings' | 'generatedBy'>, sources: Source[], items: ClinicalItem[]): string[] {
  const warnings: string[] = [];
  const ids = new Set(sources.map((x) => x.id));
  const sourceText = sources.map((x) => x.text).join(' ').toLowerCase();
  const sourceNumbers = new Set(numbersIn(sourceText));
  const structuredDrugs = items.filter((i) => i.kind === 'traitement').map((i) => String(i.data.name).toLowerCase());
  const allText = [...s.paragraphs.map((p) => p.text), ...s.followUp, ...s.vigilance].join(' ');
  s.paragraphs.forEach((p, idx) => {
    if (!p.sources.length) warnings.push(`Paragraphe ${idx + 1} sans source citée.`);
    for (const id of p.sources) if (!ids.has(id)) warnings.push(`Source inexistante citée : ${id}.`);
  });
  for (const num of new Set(numbersIn(allText))) {
    if (!sourceNumbers.has(num)) warnings.push(`Valeur « ${num} » absente des sources : à vérifier.`);
  }
  const lower = allText.toLowerCase();
  for (const drug of COMMON_DRUGS) {
    if (lower.includes(drug) && !sourceText.includes(drug) && !structuredDrugs.some((x) => x.includes(drug))) warnings.push(`Médicament « ${drug} » cité mais absent du dossier.`);
  }
  if (/aucune allergie|pas d'allergie/i.test(allText) && items.some((i) => i.kind === 'allergie')) warnings.push('La synthèse affirme une absence d\'allergie alors que le dossier en contient.');
  return warnings;
}

function extractive(sources: Source[], enc: Encounter): Omit<Synthesis, 'warnings'> {
  const firstSentences = (t: string) => (t.match(/[^.!?]+[.!?]?/g) ?? [t]).slice(0, 2).join(' ').trim();
  return {
    paragraphs: sources.filter((s) => s.id.startsWith('T') || s.id.startsWith('N')).map((s) => ({ text: firstSentences(s.text), sources: [s.id] })),
    followUp: enc.data.dischargePlan?.followUp ? [enc.data.dischargePlan.followUp] : [],
    vigilance: [],
    generatedBy: 'le mode dégradé (extraction des notes, sans IA)',
  };
}

export async function draftDischargeSynthesis(p: Patient, enc: Encounter, items: ClinicalItem[]) {
  const sources = buildSources(enc, items);
  const ps = pseudonymizer(p);
  const masked = sources.map((s) => `[${s.id}] ${s.label}\n${ps.mask(s.text)}`).join('\n\n');
  const context = `Patient : ${p.identity.sex === 'F' ? 'femme' : 'homme'}, ${Math.floor((Date.now() - Date.parse(p.identity.birthDate)) / 31_557_600_000)} ans.
Séjour : ${enc.kind}, motif "${ps.mask(enc.data.reason)}". Destination de sortie : ${enc.data.dischargePlan?.destination ?? 'non précisée'}. Suivi prévu : ${ps.mask(enc.data.dischargePlan?.followUp ?? 'non précisé')}.

SOURCES :
${masked}`;
  let draft: Omit<Synthesis, 'warnings'>;
  let mode: 'ia' | 'degrade' = 'ia';
  try {
    const status = await aiStatus();
    if (!status.ok) throw new Error(status.error ?? 'Modèle indisponible');
    const j = (await chatJson(SYSTEM, context)) as Partial<Synthesis>;
    draft = {
      paragraphs: (j.paragraphs ?? []).filter((x) => x && typeof x.text === 'string').map((x) => ({ text: x.text, sources: Array.isArray(x.sources) ? x.sources.map(String) : [] })),
      followUp: (j.followUp ?? []).map(String), vigilance: (j.vigilance ?? []).map(String),
      generatedBy: `Mistral (${config.mistral.model}, hébergé dans l'établissement)`,
    };
    if (!draft.paragraphs.length) throw new Error('Synthèse vide');
  } catch (e) {
    mode = 'degrade';
    draft = extractive(sources, enc);
    draft.followUp = draft.followUp.length ? draft.followUp : [];
    (draft as Synthesis).warnings = [`IA indisponible (${e instanceof Error ? e.message : e}) : synthèse extractive à reformuler.`];
  }
  // Re-identification is never needed: the model only ever wrote "le patient".
  const unmask = (t: string) => t.replace(/\[(NOM|PRENOM)\]/g, p.identity.sex === 'F' ? 'la patiente' : 'le patient');
  draft.paragraphs = draft.paragraphs.map((x) => ({ ...x, text: unmask(x.text) }));
  const warnings = [...((draft as Synthesis).warnings ?? []), ...checkSynthesis(draft, sources, items)];
  return { synthesis: { ...draft, warnings } as Synthesis, sources, mode };
}

/* ---------- Assisted input: extract identity fields from free text ---------- */

const EXTRACT_SYSTEM = `Tu extrais des données administratives d'un texte libre (courrier d'adressage, fiche de transfert, notes d'accueil) pour pré-remplir un formulaire d'admission hospitalière en France.
N'invente rien : laisse vide ce qui n'est pas écrit. Dates au format AAAA-MM-JJ. Sexe : "M", "F" ou "".
Réponds uniquement en JSON : {"birthName":"","usedName":"","givenNames":"","sex":"","birthDate":"","phone":"","email":"","addressLine":"","postalCode":"","city":"","gpName":"","trustedPersonName":"","trustedPersonPhone":"","reason":""}`;

export function extractIdentityRules(text: string) {
  const out: Record<string, string> = {};
  const date = text.match(/\b(\d{2})[/.-](\d{2})[/.-](\d{4})\b/);
  if (date) out.birthDate = `${date[3]}-${date[2]}-${date[1]}`;
  const phone = text.match(/\b0[1-9](?:[ .-]?\d{2}){4}\b/);
  if (phone) out.phone = phone[0].replace(/[ .-]/g, '').replace(/(\d{2})(?=\d)/g, '$1 ');
  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
  if (email) out.email = email[0];
  const cp = text.match(/\b(\d{5})\s+([A-ZÉÈÀa-zéèàêîôûç' -]+)/);
  if (cp) { out.postalCode = cp[1]; out.city = cp[2].trim().split(/\n/)[0]; }
  const name = text.match(/\b(M\.|Mme|Monsieur|Madame)\s+([A-ZÉÈ][A-ZÉÈ' -]+)\s+([A-ZÉÈ][a-zéèëï-]+)/);
  if (name) { out.sex = /^(M\.|Monsieur)$/.test(name[1]) ? 'M' : 'F'; out.birthName = name[2].trim(); out.givenNames = name[3]; }
  const dr = text.match(/\b(?:Dr|Docteur)\.?\s+([A-ZÉÈ][\wéèëï-]+(?:\s+[A-ZÉÈ][\wéèëï-]+)?)/);
  if (dr) out.gpName = `Dr ${dr[1]}`;
  return out;
}

export async function extractIdentity(text: string) {
  const status = await aiStatus();
  if (status.ok) {
    try {
      const j = (await chatJson(EXTRACT_SYSTEM, text.slice(0, 6000))) as Record<string, string>;
      const clean: Record<string, string> = {};
      for (const [k, v] of Object.entries(j)) if (typeof v === 'string' && v.trim()) clean[k] = v.trim();
      // Every extracted value must literally appear in the source text (dates excepted, reformatted).
      const flat = text.toLowerCase();
      const unverified = Object.entries(clean).filter(([k, v]) => k !== 'birthDate' && k !== 'sex' && !flat.includes(v.toLowerCase().split(' ')[0])).map(([k]) => k);
      return { fields: clean, unverified, mode: 'ia' as const };
    } catch { /* fall through to rules */ }
  }
  return { fields: extractIdentityRules(text), unverified: [] as string[], mode: 'regles' as const };
}

export { firstGivenName };
