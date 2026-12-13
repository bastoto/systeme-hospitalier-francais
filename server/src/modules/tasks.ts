import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import type { Role } from '../auth.ts';

export type Task = {
  id: string; kind: string; title: string; detail: string | null; role: Role; priority: 'basse' | 'normale' | 'haute' | 'urgente';
  patient_id: string | null; encounter_id: string | null; ref: string | null; status: string; created_at: string; created_by: string; unit: string | null;
};

export function createTask(t: { kind: string; title: string; detail?: string; role: Role; priority?: Task['priority']; patientId?: string | null; encounterId?: string | null; ref?: string | null; by: string; unit?: string | null }) {
  // Idempotent: do not open the same task twice for the same reference.
  if (t.ref) {
    const existing = get<{ id: string }>("SELECT id FROM tasks WHERE kind = ? AND ref = ? AND status = 'a_faire'", t.kind, t.ref);
    if (existing) return existing.id;
  }
  const id = crypto.randomUUID();
  run(
    'INSERT INTO tasks(id, kind, title, detail, role, priority, patient_id, encounter_id, ref, status, created_at, created_by, unit) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id, t.kind, t.title, t.detail ?? null, t.role, t.priority ?? 'normale', t.patientId ?? null, t.encounterId ?? null, t.ref ?? null, 'a_faire', now(), t.by, t.unit ?? null,
  );
  return id;
}

export function closeTasks(kind: string, ref: string, by: string) {
  run("UPDATE tasks SET status = 'fait', done_at = ?, done_by = ? WHERE kind = ? AND ref = ? AND status = 'a_faire'", now(), by, kind, ref);
}

/** Tasks of a role; tasks addressed to a unit are shown only to that unit's staff (and to staff with no unit). */
export function listTasks(role: string, unit: string | null = null, includeDone = false) {
  return all<Task>(
    `SELECT * FROM tasks WHERE role = ? AND (unit IS NULL OR ? IS NULL OR unit = ?) ${includeDone ? '' : "AND status = 'a_faire'"}
     ORDER BY CASE priority WHEN 'urgente' THEN 0 WHEN 'haute' THEN 1 WHEN 'normale' THEN 2 ELSE 3 END, created_at DESC LIMIT 200`,
    role, unit, unit,
  );
}

export function completeTask(id: string, by: string) {
  run("UPDATE tasks SET status = 'fait', done_at = ?, done_by = ? WHERE id = ?", now(), by, id);
}

export function taskCounts() {
  return all<{ role: string; n: number }>("SELECT role, COUNT(*) AS n FROM tasks WHERE status = 'a_faire' GROUP BY role");
}
