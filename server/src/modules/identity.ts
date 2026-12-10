import crypto from 'node:crypto';
import { all, get, nextCounter, now, run, tx } from '../db.ts';
import { blindIndex, normalize, openJson, phoneticFr, sealJson } from '../crypto/envelope.ts';
import { isValidNir } from './nir.ts';

/**
 * Single patient identity ("golden record") following the Référentiel National
 * d'Identitovigilance (RNIV). Each field keeps its provenance so staff confirm data
 * instead of re-entering it, and every document is generated from this record.
 */
export type IdStatus = 'provisoire' | 'recuperee' | 'validee' | 'qualifiee';
export type Provenance = { source: string; by: string; at: string };
export type IdDocument = { type: 'CNI' | 'passeport' | 'titre_sejour' | 'acte_naissance' | 'livret_famille'; checkedBy: string; checkedAt: string };
export type Identity = {
  birthName: string; usedName?: string; givenNames: string; usedGivenName?: string;
  sex: 'M' | 'F' | 'I'; birthDate: string; birthPlaceCode?: string;
  ins?: { matricule: string; oid: string; retrievedAt: string };
  idDocument?: IdDocument;
  address?: { line: string; postalCode: string; city: string };
  phone?: string; email?: string;
  gp?: { name: string; rpps?: string; mssante?: string; city?: string };
  trustedPerson?: { name: string; relation: string; phone: string };
  emergencyContact?: { name: string; relation: string; phone: string };
  occupation?: string; employer?: string;
  provisionalReason?: string;
  provenance: Record<string, Provenance>;
};
export type Patient = { id: string; ipp: string; status: IdStatus; identity: Identity; mergedInto: string | null; createdAt: string; updatedAt: string };

const HIGH_TRUST_DOCS = new Set(['CNI', 'passeport', 'titre_sejour']);
const aad = (id: string) => `patients|${id}|data`;

/** RNIV status: INS retrieved via INSi and/or identity checked on a high-trust ID document. */
export function computeStatus(i: Identity): IdStatus {
  const highTrust = i.idDocument && HIGH_TRUST_DOCS.has(i.idDocument.type);
  if (i.ins && highTrust) return 'qualifiee';
  if (highTrust) return 'validee';
  if (i.ins) return 'recuperee';
  return 'provisoire';
}

export const firstGivenName = (i: Identity) => i.givenNames.trim().split(/\s+/)[0] ?? '';
export const displayName = (i: Identity) => `${(i.usedName || i.birthName).toUpperCase()} ${i.usedGivenName || firstGivenName(i)}`;

function indexes(i: Identity) {
  return {
    family: blindIndex('family', i.birthName),
    phon: blindIndex('phon', phoneticFr(i.birthName)),
    birth: blindIndex('birth', i.birthDate),
    nir: i.ins ? blindIndex('nir', i.ins.matricule) : null,
    birthname: i.usedName ? blindIndex('family', i.usedName) : null,
  };
}

function validate(i: Identity) {
  if (!i.birthName?.trim()) throw new Error('Nom de naissance obligatoire');
  if (!i.givenNames?.trim()) throw new Error('Prénom(s) de naissance obligatoire(s)');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.birthDate)) throw new Error('Date de naissance invalide');
  if (!['M', 'F', 'I'].includes(i.sex)) throw new Error('Sexe invalide');
  if (i.ins && !isValidNir(i.ins.matricule)) throw new Error('Matricule INS invalide (clé de contrôle)');
}

export function rowToPatient(r: { id: string; ipp: string; identity_status: IdStatus; data_enc: string; merged_into: string | null; created_at: string; updated_at: string }): Patient {
  return { id: r.id, ipp: r.ipp, status: r.identity_status, identity: openJson<Identity>(r.data_enc, aad(r.id)), mergedInto: r.merged_into, createdAt: r.created_at, updatedAt: r.updated_at };
}

export function getPatient(id: string): Patient | null {
  const r = get<any>('SELECT * FROM patients WHERE id = ?', id);
  return r ? rowToPatient(r) : null;
}

export function createPatient(input: Omit<Identity, 'provenance'> & { provenance?: Identity['provenance'] }, by: string, source: string): Patient {
  const identity: Identity = { ...input, provenance: input.provenance ?? {} };
  for (const k of Object.keys(input)) if (k !== 'provenance' && !identity.provenance[k]) identity.provenance[k] = { source, by, at: now() };
  validate(identity);
  const id = crypto.randomUUID();
  const ipp = `IPP${String(nextCounter('ipp')).padStart(8, '0')}`;
  const ix = indexes(identity);
  const t = now();
  run(
    `INSERT INTO patients(id, ipp, identity_status, data_enc, family_bidx, phon_bidx, birth_bidx, nir_bidx, birthname_bidx, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    id, ipp, computeStatus(identity), sealJson(identity, aad(id)), ix.family, ix.phon, ix.birth, ix.nir, ix.birthname, t, t,
  );
  return getPatient(id)!;
}

/** Update fields, keeping provenance. Traits returned by INSi must not be altered by hand. */
export function updatePatient(id: string, patch: Partial<Identity>, by: string, source: string): Patient {
  const p = getPatient(id);
  if (!p) throw new Error('Patient introuvable');
  if (p.mergedInto) throw new Error('Identité fusionnée : utiliser le dossier de référence');
  const locked = ['birthName', 'givenNames', 'sex', 'birthDate', 'birthPlaceCode'];
  if (p.identity.ins && source !== 'insi') {
    for (const k of locked) {
      const v = (patch as Record<string, unknown>)[k];
      if (v !== undefined && v !== (p.identity as Record<string, unknown>)[k]) {
        throw new Error(`Trait INS "${k}" non modifiable manuellement (identité issue de l'INSi). Signaler à la cellule d'identitovigilance.`);
      }
    }
  }
  const identity: Identity = { ...p.identity, ...patch, provenance: { ...p.identity.provenance } };
  for (const k of Object.keys(patch)) if (k !== 'provenance') identity.provenance[k] = { source, by, at: now() };
  validate(identity);
  const ix = indexes(identity);
  run(
    `UPDATE patients SET identity_status = ?, data_enc = ?, family_bidx = ?, phon_bidx = ?, birth_bidx = ?, nir_bidx = ?, birthname_bidx = ?, updated_at = ? WHERE id = ?`,
    computeStatus(identity), sealJson(identity, aad(id)), ix.family, ix.phon, ix.birth, ix.nir, ix.birthname, now(), id,
  );
  return getPatient(id)!;
}

/** Search on encrypted data through blind indexes (exact or phonetic name, birth date, INS). */
export function searchPatients(q: { name?: string; birthDate?: string; ins?: string; ipp?: string }): Patient[] {
  const where: string[] = ['merged_into IS NULL'];
  const params: unknown[] = [];
  if (q.ipp) { where.push('ipp = ?'); params.push(q.ipp.trim().toUpperCase()); }
  if (q.ins) { where.push('nir_bidx = ?'); params.push(blindIndex('nir', q.ins.replace(/\s/g, ''))); }
  if (q.birthDate) { where.push('birth_bidx = ?'); params.push(blindIndex('birth', q.birthDate)); }
  if (q.name) {
    where.push('(family_bidx = ? OR birthname_bidx = ? OR phon_bidx = ?)');
    params.push(blindIndex('family', q.name), blindIndex('family', q.name), blindIndex('phon', phoneticFr(q.name)));
  }
  if (params.length === 0) return all<any>('SELECT * FROM patients WHERE merged_into IS NULL ORDER BY updated_at DESC LIMIT 30').map(rowToPatient);
  return all<any>(`SELECT * FROM patients WHERE ${where.join(' AND ')} ORDER BY updated_at DESC LIMIT 50`, ...params).map(rowToPatient);
}

/* ---------- Duplicate detection ---------- */

function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const am = new Array(a.length).fill(false), bm = new Array(b.length).fill(false);
  let m = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
      if (!bm[j] && a[i] === b[j]) { am[i] = bm[j] = true; m++; break; }
    }
  }
  if (!m) return 0;
  let t = 0, k = 0;
  for (let i = 0; i < a.length; i++) if (am[i]) { while (!bm[k]) k++; if (a[i] !== b[k]) t++; k++; }
  const jaro = (m / a.length + m / b.length + (m - t / 2) / m) / 3;
  let l = 0;
  while (l < 4 && a[l] === b[l]) l++;
  return jaro + l * 0.1 * (1 - jaro);
}

export type DuplicateCandidate = { patient: Patient; score: number; reasons: string[] };

export function findDuplicates(i: Identity, excludeId?: string): DuplicateCandidate[] {
  // Blocking on blind indexes: same birth date, or same (phonetic) family name.
  const rows = all<any>(
    'SELECT * FROM patients WHERE merged_into IS NULL AND id != ? AND (birth_bidx = ? OR phon_bidx = ? OR family_bidx = ? OR (nir_bidx IS NOT NULL AND nir_bidx = ?))',
    excludeId ?? '', blindIndex('birth', i.birthDate), blindIndex('phon', phoneticFr(i.birthName)), blindIndex('family', i.usedName || i.birthName), i.ins ? blindIndex('nir', i.ins.matricule) : '-',
  );
  const out: DuplicateCandidate[] = [];
  for (const r of rows) {
    const p = rowToPatient(r);
    const o = p.identity;
    const reasons: string[] = [];
    if (i.ins && o.ins && i.ins.matricule === o.ins.matricule) { out.push({ patient: p, score: 1, reasons: ['Même matricule INS'] }); continue; }
    const nameScore = Math.max(jaroWinkler(normalize(i.birthName), normalize(o.birthName)), jaroWinkler(normalize(i.usedName ?? i.birthName), normalize(o.usedName ?? o.birthName)));
    // Compare every given name with every given name: "Lan" must match "Thi Lan".
    const gi = i.givenNames.split(/[\s,-]+/).map(normalize).filter(Boolean);
    const go = o.givenNames.split(/[\s,-]+/).map(normalize).filter(Boolean);
    const givenScore = Math.max(0, ...gi.flatMap((a) => go.map((b) => jaroWinkler(a, b))));
    const sameBirth = i.birthDate === o.birthDate;
    const swappedBirth = !sameBirth && i.birthDate.slice(0, 4) === o.birthDate.slice(0, 4) && i.birthDate.slice(5, 7) === o.birthDate.slice(8, 10) && i.birthDate.slice(8, 10) === o.birthDate.slice(5, 7);
    let score = nameScore * 0.45 + givenScore * 0.25 + (sameBirth ? 0.25 : swappedBirth ? 0.15 : 0) + (i.sex === o.sex ? 0.05 : 0);
    if (nameScore > 0.85) reasons.push(`Nom proche (${Math.round(nameScore * 100)} %)`);
    if (givenScore > 0.85) reasons.push(`Prénom proche (${Math.round(givenScore * 100)} %)`);
    if (sameBirth) reasons.push('Même date de naissance');
    if (swappedBirth) reasons.push('Jour et mois inversés');
    score = Math.round(score * 100) / 100;
    if (score >= 0.8) out.push({ patient: p, score, reasons });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Merge a duplicate into the reference record (identitovigilance cell only). */
export function mergePatients(keepId: string, dupId: string) {
  if (keepId === dupId) throw new Error('Identités identiques');
  tx(() => {
    for (const table of ['encounters', 'clinical_items', 'documents', 'coverages', 'tasks']) {
      run(`UPDATE ${table} SET patient_id = ? WHERE patient_id = ?`, keepId, dupId);
    }
    run('UPDATE patients SET merged_into = ?, updated_at = ? WHERE id = ?', keepId, now(), dupId);
  });
}
