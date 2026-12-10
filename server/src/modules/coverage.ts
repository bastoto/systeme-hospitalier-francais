import crypto from 'node:crypto';
import { get, now, run } from '../db.ts';
import { openJson, sealJson } from '../crypto/envelope.ts';
import type { Patient } from './identity.ts';

/**
 * Coverage ("droits") and billing pre-check. Rules run at admission so that missing or
 * expired rights are fixed while the patient is still at the desk, instead of coming back
 * weeks later as a FIDES / ROC rejection.
 */
export type Coverage = {
  amo?: { regime: string; caisse: string; rightsUntil: string; ald: boolean; css: boolean; ame: boolean; source: string; readAt: string };
  amc?: { name: string; number: string; contract: string; roc: boolean; source: string } | null;
  accidentTravail?: { date: string; employer?: string } | null;
};
export type Finding = { level: 'bloquant' | 'avertissement' | 'info'; code: string; message: string; action: string };

export function checkCoverage(c: Coverage, p: Patient, onDate = new Date().toISOString().slice(0, 10)): Finding[] {
  const f: Finding[] = [];
  if (!c.amo) {
    f.push({ level: 'bloquant', code: 'AMO_ABSENTE', message: 'Droits assurance maladie obligatoire non vérifiés.', action: 'Lire la carte Vitale / appli carte Vitale ou interroger CDRi.' });
  } else {
    if (c.amo.rightsUntil < onDate) f.push({ level: 'bloquant', code: 'AMO_EXPIREE', message: `Droits AMO expirés depuis le ${c.amo.rightsUntil}.`, action: 'Interroger CDRi pour des droits à jour ; à défaut, orienter vers le service social.' });
    if (c.amo.ame) f.push({ level: 'info', code: 'AME', message: "Patient bénéficiaire de l'AME.", action: "Vérifier l'attestation AME en cours de validité." });
    if (c.amo.ald) f.push({ level: 'info', code: 'ALD', message: 'Patient en ALD (exonération du ticket modérateur).', action: "Le médecin indiquera si le séjour est en rapport avec l'ALD." });
  }
  if (!c.amc && !c.amo?.css) {
    f.push({ level: 'avertissement', code: 'SANS_COMPLEMENTAIRE', message: 'Aucune complémentaire santé ni CSS connue.', action: 'Demander la carte de mutuelle. Sinon informer le patient du reste à charge (forfait journalier, ticket modérateur) ou orienter vers le service social.' });
  }
  if (c.amc && !c.amc.roc) {
    f.push({ level: 'info', code: 'AMC_HORS_ROC', message: `Complémentaire « ${c.amc.name} » non raccordée à ROC.`, action: 'Envoyer une demande de prise en charge (PEC) à la complémentaire.' });
  }
  if (p.status !== 'qualifiee') {
    f.push({ level: 'avertissement', code: 'INS_NON_QUALIFIEE', message: `Identité ${p.status} : INS non qualifiée.`, action: "Vérifier une pièce d'identité à haut niveau de confiance et interroger l'INSi (alimentation DMP impossible sinon)." });
  }
  if (!p.identity.address) f.push({ level: 'avertissement', code: 'ADRESSE', message: 'Adresse postale absente.', action: 'Compléter pour la facturation et les courriers.' });
  if (!p.identity.phone) f.push({ level: 'avertissement', code: 'TELEPHONE', message: 'Téléphone absent.', action: 'Compléter pour le suivi et le recouvrement.' });
  if (!p.identity.gp) f.push({ level: 'info', code: 'MEDECIN_TRAITANT', message: 'Médecin traitant non renseigné.', action: 'Le demander : la lettre de liaison lui sera adressée par MSSanté.' });
  return f;
}

export function saveCoverage(patient: Patient, c: Coverage) {
  const findings = checkCoverage(c, patient);
  const status = findings.some((x) => x.level === 'bloquant') ? 'bloquant' : findings.some((x) => x.level === 'avertissement') ? 'a_completer' : 'ok';
  const existing = get<{ id: string }>('SELECT id FROM coverages WHERE patient_id = ?', patient.id);
  const id = existing?.id ?? crypto.randomUUID();
  const enc = sealJson(c, `coverages|${id}|data`);
  if (existing) run('UPDATE coverages SET data_enc = ?, status = ?, findings = ?, checked_at = ? WHERE id = ?', enc, status, JSON.stringify(findings), now(), id);
  else run('INSERT INTO coverages(id, patient_id, data_enc, status, findings, checked_at) VALUES (?,?,?,?,?,?)', id, patient.id, enc, status, JSON.stringify(findings), now());
  return { id, status, findings, coverage: c };
}

export function getCoverage(patientId: string) {
  const r = get<{ id: string; data_enc: string; status: string; findings: string; checked_at: string }>('SELECT * FROM coverages WHERE patient_id = ?', patientId);
  if (!r) return null;
  return { id: r.id, status: r.status, findings: JSON.parse(r.findings) as Finding[], checkedAt: r.checked_at, coverage: openJson<Coverage>(r.data_enc, `coverages|${r.id}|data`) };
}
