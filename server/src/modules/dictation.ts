import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { config } from '../config.ts';
import { getEncounter } from './encounters.ts';
import { getPatient } from './identity.ts';
import { aiStatus, chatJson, pseudonymizer } from './ai.ts';

/**
 * Dictation and ambient transcription with Voxtral (Mistral's speech model), hosted in the hospital.
 * Real process (2.9, 2.2): dictation → typing by secretaries → validation → mailing; backlogs of more
 * than 30 days before speech recognition at CHU Nantes, "jusqu'à deux mois" at CHRU Nancy (vendor data);
 * Colmar: letter validation "rarement en moins de deux à trois mois". Ambient recording of consultations
 * is framed by the HAS-CNIL recommendations: the patient is informed and may object, the recording is
 * kept no longer than needed, the professional validates the output.
 * Here audio goes to the hospital's own Voxtral endpoint and is never stored; ambient mode requires the
 * recorded information of the patient and the absence of objection; the transcript (optionally structured
 * by Mistral from a pseudonymised text) becomes a DRAFT note, outside the record until its author
 * validates it. Without a reachable model, the professional types or pastes the text (degraded mode).
 */
export const MODES: Record<string, string> = { dictee: 'Dictée', ambiant: 'Consultation (transcription ambiante)' };
const MAX_AUDIO_BYTES = 3 * 1024 * 1024; // serverless request bodies are capped at 4.5 MB
type Consent = { informed: boolean; noObjection: boolean; at: string } | null;
type Draft = { title: string; text: string; mode: string; source: 'voxtral' | 'saisie'; structuredBy: string | null; consent: Consent; audioDeleted: boolean; transcriptRaw: string };
const caad = (id: string) => `clinical_items|${id}|data`;

export async function transcribe(audio: Buffer, mime: string): Promise<string> {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(audio)], { type: mime || 'audio/webm' }), 'dictee.webm');
  form.append('model', config.voxtral.model);
  form.append('language', 'fr');
  const r = await fetch(`${config.voxtral.baseUrl}/audio/transcriptions`, {
    method: 'POST', body: form, signal: AbortSignal.timeout(config.voxtral.timeoutMs),
    headers: config.mistral.apiKey ? { Authorization: `Bearer ${config.mistral.apiKey}` } : {},
  });
  if (!r.ok) throw new Error(`Voxtral indisponible (HTTP ${r.status})`);
  const j = (await r.json()) as { text?: string };
  if (!j.text?.trim()) throw new Error('Transcription vide');
  return j.text.trim();
}

const SECTIONS = 'Motif, Histoire / plainte, Examen, Conclusion, Conduite à tenir';

/** Ambient transcripts are structured into note sections from a pseudonymised text; dictation is kept as said. */
async function structure(text: string, patientId: string) {
  const st = await aiStatus();
  if (!st.ok) return { text, by: null as string | null };
  const p = getPatient(patientId)!;
  const ps = pseudonymizer(p);
  try {
    const j = (await chatJson(`Tu mets en forme la transcription d'une consultation hospitalière en note médicale française, sections : ${SECTIONS}. N'ajoute rien qui ne soit pas dit ; omets les échanges sans intérêt clinique. Réponds en JSON {"note":"..."}.`, ps.mask(text))) as { note?: string };
    if (j.note && j.note.length > 20) return { text: j.note.replace(/\[(NOM|PRENOM)\]/g, p.identity.sex === 'F' ? 'la patiente' : 'le patient'), by: `Mistral (${config.mistral.model})` };
  } catch { /* keep raw transcript */ }
  return { text, by: null };
}

export async function createDraft(encId: string, x: { mode: string; audioBase64?: string; mime?: string; text?: string; consent?: { informed?: boolean; noObjection?: boolean } }, user: { id: string; role: string }) {
  if (!MODES[x.mode]) throw new Error('Mode inconnu');
  const e = getEncounter(encId);
  if (!e) throw new Error('Séjour introuvable');
  let consent: Consent = null;
  if (x.mode === 'ambiant') {
    if (!x.consent?.informed || !x.consent?.noObjection) throw new Error('Transcription ambiante : le patient doit être informé et ne pas s\'y opposer (recommandations HAS-CNIL)');
    consent = { informed: true, noObjection: true, at: now() };
  }
  let raw: string, source: 'voxtral' | 'saisie';
  if (x.audioBase64) {
    const audio = Buffer.from(x.audioBase64, 'base64');
    if (audio.length > MAX_AUDIO_BYTES) throw new Error('Enregistrement trop long (3 Mo, environ 3 minutes)');
    try { raw = await transcribe(audio, x.mime ?? 'audio/webm'); source = 'voxtral'; }
    catch (err) { throw new Error(`${err instanceof Error ? err.message : err} — mode dégradé : saisissez ou collez le texte.`); }
    finally { audio.fill(0); } // the audio is never stored
  } else {
    raw = (x.text ?? '').trim();
    if (raw.length < 5) throw new Error('Texte vide');
    source = 'saisie';
  }
  const s = x.mode === 'ambiant' ? await structure(raw, e.patientId) : { text: raw, by: null };
  const id = crypto.randomUUID();
  const draft: Draft = { title: MODES[x.mode], text: s.text, mode: x.mode, source, structuredBy: s.by, consent, audioDeleted: Boolean(x.audioBase64), transcriptRaw: raw };
  run('INSERT INTO clinical_items(id, patient_id, encounter_id, kind, data_enc, author_id, author_role, created_at, status) VALUES (?,?,?,?,?,?,?,?,?)',
    id, e.patientId, encId, 'note', sealJson(draft, caad(id)), user.id, user.role, now(), 'brouillon');
  return { id, source, structuredBy: s.by };
}

export function listDrafts(encId: string, userId: string) {
  return all<{ id: string; data_enc: string; created_at: string }>("SELECT id, data_enc, created_at FROM clinical_items WHERE encounter_id = ? AND author_id = ? AND status = 'brouillon' ORDER BY created_at DESC", encId, userId)
    .map((r) => ({ id: r.id, createdAt: r.created_at, ...openJson<Draft>(r.data_enc, caad(r.id)) }));
}

/** Only the author validates (the validator must have been present at the encounter). */
export function validateDraft(id: string, text: string, userId: string) {
  const r = get<{ data_enc: string; author_id: string; status: string }>('SELECT data_enc, author_id, status FROM clinical_items WHERE id = ?', id);
  if (!r || r.status !== 'brouillon') throw new Error('Brouillon introuvable');
  if (r.author_id !== userId) throw new Error('Seul l\'auteur de l\'enregistrement peut valider la note');
  const d = openJson<Draft>(r.data_enc, caad(id));
  const final = { title: d.title, text: text.trim() || d.text, source: d.source, mode: d.mode, consent: d.consent, structuredBy: d.structuredBy, validatedAt: now() };
  run("UPDATE clinical_items SET data_enc = ?, status = 'actif' WHERE id = ?", sealJson(final, caad(id)), id);
}

export function discardDraft(id: string, userId: string) {
  run("UPDATE clinical_items SET status = 'retire' WHERE id = ? AND author_id = ? AND status = 'brouillon'", id, userId);
}

export async function voxtralStatus() {
  try {
    const r = await fetch(`${config.voxtral.baseUrl}/models`, { signal: AbortSignal.timeout(2500), headers: config.mistral.apiKey ? { Authorization: `Bearer ${config.mistral.apiKey}` } : {} });
    return { ok: r.ok, endpoint: config.voxtral.baseUrl, model: config.voxtral.model };
  } catch (e) { return { ok: false, endpoint: config.voxtral.baseUrl, model: config.voxtral.model, error: e instanceof Error ? e.message : String(e) }; }
}
