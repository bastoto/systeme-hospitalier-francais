import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.ts';

fs.mkdirSync(config.dataDir, { recursive: true });

export const db = new DatabaseSync(config.dbFile);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');

/*
 * Data model. Every column holding personal health data is sealed (envelope encryption,
 * columns suffixed _enc). Clear-text columns hold only identifiers, statuses, timestamps and
 * keyed blind indexes (suffix _bidx) used for search.
 */
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL,
  role TEXT NOT NULL, unit TEXT, rpps TEXT, password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL, ip TEXT
);
CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY, ipp TEXT UNIQUE NOT NULL,
  identity_status TEXT NOT NULL,           -- provisoire | recuperee | validee | qualifiee
  data_enc TEXT NOT NULL,                  -- identity, contacts, GP, trusted person + provenance
  family_bidx TEXT, phon_bidx TEXT, birth_bidx TEXT, nir_bidx TEXT, birthname_bidx TEXT,
  merged_into TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_pat_birth ON patients(birth_bidx);
CREATE INDEX IF NOT EXISTS ix_pat_family ON patients(family_bidx);
CREATE INDEX IF NOT EXISTS ix_pat_phon ON patients(phon_bidx);
CREATE INDEX IF NOT EXISTS ix_pat_nir ON patients(nir_bidx);
CREATE TABLE IF NOT EXISTS coverages (
  id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(id),
  data_enc TEXT NOT NULL, status TEXT NOT NULL, findings TEXT NOT NULL DEFAULT '[]',
  checked_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS units (
  code TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, floor TEXT, ror_id TEXT
);
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY, unit TEXT NOT NULL REFERENCES units(code), label TEXT NOT NULL,
  x INTEGER NOT NULL, y INTEGER NOT NULL, w INTEGER NOT NULL, h INTEGER NOT NULL, zone_beacon TEXT
);
CREATE TABLE IF NOT EXISTS encounters (
  id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(id),
  kind TEXT NOT NULL,                      -- urgence | hospitalisation | ambulatoire
  status TEXT NOT NULL,                    -- attente | en_cours | sortie_prevue | sorti
  unit TEXT NOT NULL REFERENCES units(code),
  bed_id TEXT, triage_level TEXT, arrival_at TEXT NOT NULL, planned_discharge_at TEXT,
  discharged_at TEXT, data_enc TEXT NOT NULL, created_by TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_enc_patient ON encounters(patient_id);
CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT, encounter_id TEXT NOT NULL REFERENCES encounters(id),
  kind TEXT NOT NULL, from_unit TEXT, to_unit TEXT, bed_id TEXT, at TEXT NOT NULL, actor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS clinical_items (
  id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(id), encounter_id TEXT,
  kind TEXT NOT NULL,                      -- note | allergie | traitement | diagnostic | resultat | constantes
  data_enc TEXT NOT NULL, author_id TEXT NOT NULL, author_role TEXT NOT NULL, created_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'actif'
);
CREATE INDEX IF NOT EXISTS ix_clin_enc ON clinical_items(encounter_id);
CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY, patient_id TEXT NOT NULL REFERENCES patients(id), encounter_id TEXT,
  template TEXT NOT NULL, title TEXT NOT NULL,
  status TEXT NOT NULL,                    -- brouillon | valide | envoye
  content_enc TEXT NOT NULL, content_hash TEXT NOT NULL, ai_assisted INTEGER NOT NULL DEFAULT 0,
  created_by TEXT NOT NULL, created_at TEXT NOT NULL, validated_by TEXT, validated_at TEXT,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT NOT NULL, -- mssante | dmp | ror | hl7
  ref TEXT, recipient TEXT, summary TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS beds (
  id TEXT PRIMARY KEY, unit TEXT NOT NULL REFERENCES units(code), room_id TEXT REFERENCES rooms(id),
  label TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'lit',   -- lit | brancard | box
  capacity_state TEXT NOT NULL DEFAULT 'ouvert',           -- ouvert | ferme_personnel | ferme_travaux | supplementaire
  status TEXT NOT NULL DEFAULT 'libre',                    -- libre | reserve | occupe | sortie_prevue | libere | nettoyage
  encounter_id TEXT, conflict TEXT, zone TEXT, status_since TEXT NOT NULL,
  x INTEGER NOT NULL DEFAULT 0, y INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS bed_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, bed_id TEXT NOT NULL, from_status TEXT, to_status TEXT,
  source TEXT NOT NULL, detail TEXT, at TEXT NOT NULL, actor TEXT
);
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY, serial TEXT UNIQUE NOT NULL, kind TEXT NOT NULL, -- bouton_lit | balise_ble
  status TEXT NOT NULL,                    -- en_attente | appaire | retire
  bed_id TEXT, pairing_code_hash TEXT, secret_enc TEXT, firmware TEXT,
  battery INTEGER, last_seen TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS device_nonces (nonce TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, detail TEXT,
  role TEXT NOT NULL, priority TEXT NOT NULL DEFAULT 'normale',
  patient_id TEXT, encounter_id TEXT, ref TEXT, status TEXT NOT NULL DEFAULT 'a_faire',
  created_at TEXT NOT NULL, created_by TEXT NOT NULL, done_at TEXT, done_by TEXT
);
CREATE TABLE IF NOT EXISTS workflow_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT, workflow TEXT NOT NULL, trigger_event TEXT NOT NULL,
  ref TEXT, steps TEXT NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL, duration_ms INTEGER
);
CREATE TABLE IF NOT EXISTS access_grants (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, patient_id TEXT NOT NULL, reason TEXT NOT NULL,
  granted_at TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, actor TEXT NOT NULL, role TEXT,
  action TEXT NOT NULL, resource TEXT, resource_id TEXT, patient_id TEXT, outcome TEXT NOT NULL,
  detail TEXT, ip TEXT, prev_hash TEXT NOT NULL, hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
`);

export const now = () => new Date().toISOString();

export function nextCounter(name: string): number {
  db.prepare('INSERT INTO counters(name, value) VALUES (?, 0) ON CONFLICT(name) DO NOTHING').run(name);
  db.prepare('UPDATE counters SET value = value + 1 WHERE name = ?').run(name);
  return (db.prepare('SELECT value FROM counters WHERE name = ?').get(name) as { value: number }).value;
}

export function tx<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

export type Row = Record<string, unknown>;
export const all = <T = Row>(sql: string, ...p: unknown[]) => db.prepare(sql).all(...(p as never[])) as T[];
export const get = <T = Row>(sql: string, ...p: unknown[]) => db.prepare(sql).get(...(p as never[])) as T | undefined;
export const run = (sql: string, ...p: unknown[]) => db.prepare(sql).run(...(p as never[]));
