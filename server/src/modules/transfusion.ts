import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import { getEncounter, listClinical } from './encounters.ts';
import { displayName, getPatient } from './identity.ts';
import { createTask } from './tasks.ts';
import { sendExternal } from './national.ts';

/**
 * Electronic blood-product (PSL) orders.
 * Real process (2.6): prescription often on paper with a stuck label → order phoned, faxed or carried to
 * the EFS → delivery → transport by ward staff → reception check → bedside final check → traceability
 * returned. Evidence: 174 wrong-recipient or wrong-destination incidents in 2023, 65 actually transfused,
 * failures clustering at delivery, ward reception and bedside control (ANSM haemovigilance 2023); CHU
 * Toulouse 2021: the ICU software "ne permet pas déclencher une commande de PSL… nécessite une ordonnance
 * papier", a label for the wrong box was stuck on the order walked to the EFS.
 * Here the order is created from the record (identity carried, no label), its pre-transfusion checks are
 * read from the results (two ABO-RH determinations, antibody screen under 72 h), it is sent electronically,
 * each step is timestamped by a person, and the bedside control stays a manual act the nurse confirms
 * (regulated controls are never replaced by software).
 */
export const PRODUCTS: Record<string, string> = { CGR: 'Concentré de globules rouges', PFC: 'Plasma frais congelé', CPA: 'Concentré de plaquettes d\'aphérèse', MCP: 'Mélange de concentrés de plaquettes' };
export const URGENCY: Record<string, string> = { UVI: 'Urgence vitale immédiate (sans délai)', UV: 'Urgence vitale (moins de 30 min)', UR: 'Urgence relative (2 à 3 h)', P: 'Programmée' };
export const STATUS: Record<string, string> = { envoyee: 'Envoyée à l\'EFS', delivree: 'Délivrée par l\'EFS', receptionnee: 'Réceptionnée dans le service', transfusee: 'Transfusée', tracee: 'Traçabilité retournée', annulee: 'Annulée' };
export const BEDSIDE_CHECKS: Record<string, string> = {
  identite: 'Identité du patient vérifiée avec lui et concordante avec la prescription et le produit',
  produit: 'Produit conforme à la prescription (type, nombre, qualifications), date de péremption, aspect',
  compatibilite: 'Contrôle de compatibilité ABO au lit du patient réalisé (carte de contrôle ultime)',
};
const RAI_VALIDITY_H = 72;

type Product = { type: string; qty: number; lots?: string[] };
type Data = { products: Product[]; indication: string; checks: { groups: number; raiAt: string | null; identity: string }; warnings: string[]; bedside: Record<string, boolean> | null; prescriber: string; receivedBy: string | null; bedsideBy: string | null };
type Row = { id: string; encounter_id: string; patient_id: string; urgency: string; data_enc: string; status: string; prescribed_by: string; prescribed_at: string; sent_at: string | null; delivered_at: string | null; received_at: string | null; received_by: string | null; bedside_at: string | null; bedside_by: string | null; transfused_at: string | null; traced_at: string | null };
type Actor = { id: string; display_name: string };
const aad = (id: string) => `blood_orders|${id}|data`;

/** Pre-transfusion tests read from the record's results. */
export function pretransfusion(encId: string) {
  const e = getEncounter(encId)!;
  const items = listClinical(e.patientId).filter((i) => i.kind === 'resultat');
  const groups = items.filter((i) => /groupe|abo/i.test(String(i.data.label))).length;
  const rai = items.filter((i) => /\bRAI\b|agglutinines irrégulières/i.test(String(i.data.label))).at(-1);
  const raiValid = Boolean(rai && Date.now() - Date.parse(rai.createdAt) < RAI_VALIDITY_H * 3_600_000);
  const p = getPatient(e.patientId)!;
  return { groups, raiAt: rai?.createdAt ?? null, raiValid, identity: p.status };
}

export function orderBlood(encId: string, x: { products: Product[]; indication: string; urgency: string }, user: Actor) {
  if (!URGENCY[x.urgency]) throw new Error('Niveau d\'urgence obligatoire');
  const products = (x.products ?? []).filter((p) => PRODUCTS[p.type] && p.qty >= 1 && p.qty <= 10);
  if (!products.length) throw new Error('Au moins un produit');
  if ((x.indication ?? '').trim().length < 5) throw new Error('Indication obligatoire');
  const e = getEncounter(encId);
  if (!e || e.status === 'sorti') throw new Error('Séjour non actif');
  const c = pretransfusion(encId);
  const w: string[] = [];
  // Without a vital emergency, immunohaematology must be complete before ordering (simplified rules).
  if (['P', 'UR'].includes(x.urgency)) {
    const missing = [c.groups < 2 && 'deux déterminations du groupe ABO-RH1', !c.raiValid && `une RAI de moins de ${RAI_VALIDITY_H} h`].filter(Boolean);
    if (missing.length) throw new Error(`Commande impossible hors urgence vitale : il manque ${missing.join(' et ')}`);
  } else {
    if (c.groups < 2) w.push('Groupe ABO-RH1 incomplet : produits délivrés selon le protocole d\'urgence vitale.');
    if (!c.raiValid) w.push('RAI absente ou périmée : prélèvement à envoyer avec la commande.');
  }
  if (!['validee', 'qualifiee'].includes(c.identity)) {
    if (!['UVI', 'UV'].includes(x.urgency)) throw new Error('Identité non validée : la vérifier avant toute commande de PSL');
    w.push(`Identité ${c.identity} : identité d'urgence, à valider dès que possible.`);
  }
  const id = crypto.randomUUID();
  const data: Data = { products, indication: x.indication.trim(), checks: { groups: c.groups, raiAt: c.raiAt, identity: c.identity }, warnings: w, bedside: null, prescriber: user.display_name, receivedBy: null, bedsideBy: null };
  run('INSERT INTO blood_orders(id, encounter_id, patient_id, urgency, data_enc, status, prescribed_by, prescribed_at, sent_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id, encId, e.patientId, x.urgency, sealJson(data, aad(id)), 'envoyee', user.id, now(), now());
  sendExternal('efs', `Commande électronique de PSL (${products.map((p) => `${p.qty} ${p.type}`).join(', ')}, ${x.urgency}) — identité et INS transmises depuis le dossier, sans ordonnance papier`, 'EFS — site de délivrance', id);
  return { id, warnings: w };
}

function step(id: string, from: string[], to: string, col: string, actor: Actor, mutate?: (d: Data) => void) {
  const r = get<Row>('SELECT * FROM blood_orders WHERE id = ?', id);
  if (!r || !from.includes(r.status)) throw new Error(`Étape impossible (${r ? STATUS[r.status] : 'commande introuvable'})`);
  const d = openJson<Data>(r.data_enc, aad(id));
  mutate?.(d);
  run(`UPDATE blood_orders SET status = ?, ${col} = ?, data_enc = ? WHERE id = ?`, to, now(), sealJson(d, aad(id)), id);
  void actor;
  return r;
}

/** EFS delivery (arrives from the EFS system; simulated in the demo), with product lot numbers. */
export function deliver(id: string, actor: Actor) {
  return step(id, ['envoyee'], 'delivree', 'delivered_at', actor, (d) => { for (const p of d.products) p.lots = Array.from({ length: p.qty }, () => `${p.type}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`); });
}
export function receive(id: string, actor: Actor) {
  const r = step(id, ['delivree'], 'receptionnee', 'received_at', actor, (d) => { d.receivedBy = actor.display_name; });
  run('UPDATE blood_orders SET received_by = ? WHERE id = ?', actor.id, id);
  return r;
}
/** The nurse confirms each regulated bedside check she performed: all three are required. */
export function bedside(id: string, checks: Record<string, boolean>, actor: Actor) {
  const missing = Object.keys(BEDSIDE_CHECKS).filter((k) => checks[k] !== true);
  if (missing.length) {
    const r = get<Row>('SELECT * FROM blood_orders WHERE id = ?', id);
    if (r) createTask({ kind: 'transfusion_controle', role: 'medecin', unit: getEncounter(r.encounter_id)?.unit ?? null, priority: 'urgente', patientId: r.patient_id, encounterId: r.encounter_id, ref: id, by: actor.id,
      title: 'Contrôle ultime non conforme : transfusion suspendue', detail: `Contrôle(s) non validé(s) : ${missing.map((k) => BEDSIDE_CHECKS[k]).join(' ; ')}. Ne pas transfuser, contacter l'EFS.` });
    throw new Error('Transfusion interdite : tous les contrôles au lit du patient doivent être réalisés et conformes');
  }
  run('UPDATE blood_orders SET bedside_by = ? WHERE id = ?', actor.id, id);
  return step(id, ['receptionnee'], 'transfusee', 'transfused_at', actor, (d) => { d.bedside = checks; d.bedsideBy = actor.display_name; });
}
/** Traceability returned to the EFS from the same object (no paper slip). */
export function trace(id: string, actor: Actor) {
  const r = step(id, ['transfusee'], 'tracee', 'traced_at', actor);
  run('UPDATE blood_orders SET bedside_at = COALESCE(bedside_at, transfused_at) WHERE id = ?', id);
  sendExternal('efs', 'Traçabilité retournée : produits transfusés au patient identifié (lots, date, heure, soignant)', 'EFS — hémovigilance', r.id);
}
export function cancel(id: string, actor: Actor) {
  const r = get<Row>('SELECT * FROM blood_orders WHERE id = ?', id);
  if (!r || !['envoyee', 'delivree', 'receptionnee'].includes(r.status)) throw new Error('Annulation impossible');
  run("UPDATE blood_orders SET status = 'annulee' WHERE id = ?", id);
  sendExternal('efs', 'Annulation de la commande de PSL (retour des produits non utilisés)', 'EFS — site de délivrance', r.id);
  void actor;
}

export function orderView(r: Row) {
  const d = openJson<Data>(r.data_enc, aad(r.id));
  const p = getPatient(r.patient_id);
  return {
    id: r.id, encounterId: r.encounter_id, patientName: p ? displayName(p.identity) : '?', urgency: r.urgency, urgencyLabel: URGENCY[r.urgency], status: r.status, statusLabel: STATUS[r.status], ...d,
    times: { prescribed: r.prescribed_at, sent: r.sent_at, delivered: r.delivered_at, received: r.received_at, transfused: r.transfused_at, traced: r.traced_at },
  };
}
export const ordersFor = (encId: string) => all<Row>('SELECT * FROM blood_orders WHERE encounter_id = ? ORDER BY prescribed_at DESC', encId).map(orderView);
