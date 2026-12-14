import crypto from 'node:crypto';
import { all, get, now, run } from '../db.ts';
import { sendExternal } from './national.ts';
import { addDays, parisDay, parisISO, weekday } from './time.ts';

/**
 * Rosters, time and replacement.
 * Real process (2.15): monthly roster drafted in a spreadsheet, then typed into the time software;
 * same-day absence handled by a cascade — float pool → staff recalled from rest → overtime → short
 * contracts → agency staff (Cour des comptes RALFSS 2025); counters for payroll; medical rosters and
 * additional working time (TTA). Evidence: managers spend "plus de 50 % du temps" on rosters (ANAP);
 * only 37 % of 743 hospitals had time software (2023); a cadre phones staff "parfois même à 5h du matin";
 * Carcassonne: no automatic time count since 2018; doctors' working time "ni connu ni suivi" (IGAS-IGF 2026).
 * Here: a rules engine checks each assignment against the hospital civil-service limits (decree 2002-9:
 * 12 h maximum per day, 12 h daily rest, 36 h weekly rest, 48 h over any 7 days), the replacement cascade
 * proposes only compliant candidates step by step and notifies them all at once by push, the first to
 * accept is assigned (with a timestamp), and counters come from roster and badge events. The cadre
 * decides; candidates accept or decline themselves.
 */
export const CODES: Record<string, { label: string; start?: [number, number]; end?: [number, number]; hours: number; work: boolean }> = {
  M: { label: 'Matin 6 h 45 – 14 h 15', start: [6, 45], end: [14, 15], hours: 7.5, work: true },
  S: { label: 'Soir 13 h 45 – 21 h 15', start: [13, 45], end: [21, 15], hours: 7.5, work: true },
  N: { label: 'Nuit 21 h – 7 h', start: [21, 0], end: [7, 0], hours: 10, work: true },
  J: { label: 'Journée 12 h (7 h – 19 h)', start: [7, 0], end: [19, 0], hours: 12, work: true },
  R: { label: 'Repos', hours: 0, work: false }, CA: { label: 'Congé annuel', hours: 0, work: false }, AM: { label: 'Arrêt maladie', hours: 0, work: false },
  F: { label: 'Formation', start: [9, 0], end: [17, 0], hours: 7, work: true },
  JM: { label: 'Journée médicale 8 h 30 – 18 h', start: [8, 30], end: [18, 0], hours: 9.5, work: true },
};
export const RULES = { maxShiftH: 12, dailyRestH: 12, weeklyRestH: 36, max7DaysH: 48 };
export const STEPS: Record<string, string> = { pool: 'Équipe de suppléance (pool)', rappel: 'Rappel sur repos (volontaires)', heures_sup: 'Heures complémentaires (temps partiel)', cdd: 'Contrat court (vacataires)', interim: 'Intérim (agence)' };
const STEP_ORDER = ['pool', 'rappel', 'heures_sup', 'cdd', 'interim'];
/** Doctors: obligation of 10 half-days a week; beyond, additional working time (TTA). */
export const MEDICAL_HALF_DAYS = 10;

type Staff = { id: string; name: string; grade: string; unit: string; quota: number; user_id: string | null };
type Shift = { id: string; staff_id: string; day: string; code: string; source: string | null };
type Interval = { start: number; end: number; day: string; code: string };
type Step = { step: string; at: string; candidates: { id: string; name: string }[]; responses: { id: string; name: string; answer: 'accepte' | 'refuse'; at: string }[] };
type Req = { id: string; unit: string; day: string; code: string; grade: string; absent_staff_id: string | null; reason: string | null; status: string; step: string | null; history: string; filled_by: string | null; created_by: string; created_at: string; filled_at: string | null };

function interval(day: string, code: string): Interval | null {
  const c = CODES[code];
  if (!c?.work || !c.start || !c.end) return null;
  const start = Date.parse(parisISO(day, c.start[0], c.start[1]));
  const endDay = c.end[0] * 60 + c.end[1] <= c.start[0] * 60 + c.start[1] ? addDays(day, 1) : day;
  return { start, end: Date.parse(parisISO(endDay, c.end[0], c.end[1])), day, code };
}

/** Checks a person's schedule around a day against the legal limits; returns the violations. */
export function violations(staffId: string, around: string, override?: { day: string; code: string }) {
  const from = addDays(around, -7), to = addDays(around, 7);
  const shifts = all<Shift>('SELECT * FROM shifts WHERE staff_id = ? AND day BETWEEN ? AND ?', staffId, from, to).filter((s) => !(override && s.day === override.day));
  if (override) shifts.push({ id: 'x', staff_id: staffId, day: override.day, code: override.code, source: null });
  const iv = shifts.map((s) => interval(s.day, s.code)).filter((x): x is Interval => Boolean(x)).sort((a, b) => a.start - b.start);
  const out: string[] = [];
  for (const [i, x] of iv.entries()) {
    if ((x.end - x.start) / 3_600_000 > RULES.maxShiftH) out.push(`${x.day} : poste de plus de ${RULES.maxShiftH} h`);
    const next = iv[i + 1];
    if (next && (next.start - x.end) / 3_600_000 < RULES.dailyRestH) out.push(`${x.day} → ${next.day} : repos de ${Math.round((next.start - x.end) / 360_000) / 10} h (minimum ${RULES.dailyRestH} h)`);
  }
  // Civil week (Monday to Sunday) containing the day: 48 h maximum, and one rest of 36 consecutive hours
  // (a rest that straddles the week boundary counts for the week it overlaps).
  let mon = around; while (weekday(mon) !== 1) mon = addDays(mon, -1);
  const ws = Date.parse(parisISO(mon, 0)), we = Date.parse(parisISO(addDays(mon, 7), 0));
  const inWeek = iv.filter((x) => x.start < we && x.end > ws);
  const hours = inWeek.reduce((t, x) => t + (Math.min(x.end, we) - Math.max(x.start, ws)) / 3_600_000, 0);
  if (hours > RULES.max7DaysH) out.push(`${RULES.max7DaysH} h dépassées la semaine du ${mon} (${Math.round(hours * 10) / 10} h)`);
  if (inWeek.length) {
    const edges = [Date.parse(parisISO(from, 0)), ...iv.flatMap((x) => [x.start, x.end]), Date.parse(parisISO(addDays(to, 1), 0))];
    let best = 0;
    for (let k = 0; k + 1 < edges.length; k += 2) { const a = edges[k], b = edges[k + 1]; if (b > ws && a < we) best = Math.max(best, b - a); }
    if (best / 3_600_000 < RULES.weeklyRestH) out.push(`Pas de repos de ${RULES.weeklyRestH} h consécutives la semaine du ${mon}`);
  }
  return [...new Set(out)];
}

export function setShift(staffId: string, day: string, code: string, source = 'cadre') {
  if (!CODES[code]) throw new Error('Code de poste inconnu');
  const ex = get<{ id: string }>('SELECT id FROM shifts WHERE staff_id = ? AND day = ?', staffId, day);
  if (ex) run('UPDATE shifts SET code = ?, source = ? WHERE id = ?', code, source, ex.id);
  else run('INSERT INTO shifts(id, staff_id, day, code, source) VALUES (?,?,?,?,?)', crypto.randomUUID(), staffId, day, code, source);
}

/** Candidates for one step: same grade, free that day, and compliant once assigned. */
function candidates(step: string, r: Req) {
  const pool = (where: string, ...p: unknown[]) => all<Staff>(`SELECT * FROM staff WHERE grade = ? AND ${where}`, r.grade, ...p);
  let list: Staff[] = [];
  const freeOn = (s: Staff) => { const sh = get<Shift>('SELECT * FROM shifts WHERE staff_id = ? AND day = ?', s.id, r.day); return !sh || sh.code === 'R'; };
  if (step === 'pool') list = pool("unit = 'POOL'").filter(freeOn);
  if (step === 'rappel') list = pool('unit = ? AND quota >= 1 AND id != ?', r.unit, r.absent_staff_id ?? '').filter(freeOn);
  if (step === 'heures_sup') list = pool('unit = ? AND quota < 1 AND id != ?', r.unit, r.absent_staff_id ?? '').filter(freeOn);
  if (step === 'cdd') list = pool("unit = 'VACATAIRES'").filter(freeOn);
  if (step === 'interim') list = [{ id: 'interim', name: 'Agence d\'intérim (démo)', grade: r.grade, unit: 'INTERIM', quota: 1, user_id: null }];
  return list.filter((s) => s.id === 'interim' || !violations(s.id, r.day, { day: r.day, code: r.code }).length).map((s) => ({ id: s.id, name: s.name }));
}

/** Declares an absence: the absent person's shift becomes AM/CA, the cascade starts at the first step with candidates. */
export function openReplacement(x: { staffId: string; day: string; reason: string }, user: { id: string; display_name: string; unit: string | null }) {
  const s = get<Staff>('SELECT * FROM staff WHERE id = ?', x.staffId);
  if (!s) throw new Error('Agent inconnu');
  if (user.unit && s.unit !== user.unit) throw new Error('Agent d\'une autre unité');
  const sh = get<Shift>('SELECT * FROM shifts WHERE staff_id = ? AND day = ?', x.staffId, x.day);
  if (!sh || !CODES[sh.code]?.work) throw new Error('Cet agent n\'est pas planifié ce jour-là');
  setShift(x.staffId, x.day, x.reason === 'conge' ? 'CA' : 'AM', 'absence');
  const id = crypto.randomUUID();
  run('INSERT INTO replacement_requests(id, unit, day, code, grade, absent_staff_id, reason, status, history, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
    id, s.unit, x.day, sh.code, s.grade, s.id, x.reason, 'ouverte', '[]', user.id, now());
  advance(id);
  return id;
}

/** Moves to the next step with compliant candidates and notifies them all at once (push). */
export function advance(id: string) {
  const r = get<Req>('SELECT * FROM replacement_requests WHERE id = ?', id);
  if (!r || r.status !== 'ouverte') throw new Error('Demande close');
  const history: Step[] = JSON.parse(r.history);
  let i = r.step ? STEP_ORDER.indexOf(r.step) + 1 : 0;
  for (; i < STEP_ORDER.length; i++) {
    const c = candidates(STEP_ORDER[i], r);
    if (!c.length) { history.push({ step: STEP_ORDER[i], at: now(), candidates: [], responses: [] }); continue; }
    history.push({ step: STEP_ORDER[i], at: now(), candidates: c, responses: [] });
    run('UPDATE replacement_requests SET step = ?, history = ? WHERE id = ?', STEP_ORDER[i], JSON.stringify(history), id);
    sendExternal('push', `Remplacement ${r.unit} le ${r.day} (${CODES[r.code].label}) proposé à ${c.length} personne(s) : ${STEPS[STEP_ORDER[i]]}`, c.map((x) => x.name).join(', '), id);
    return STEP_ORDER[i];
  }
  throw new Error('Plus aucune étape disponible');
}

/** A candidate answers (in the app; simulated in the demo). The first acceptance fills the shift. */
export function respond(id: string, staffId: string, answer: 'accepte' | 'refuse') {
  const r = get<Req>('SELECT * FROM replacement_requests WHERE id = ?', id);
  if (!r || r.status !== 'ouverte') throw new Error('Demande déjà pourvue ou close');
  const history: Step[] = JSON.parse(r.history);
  const cur = history.at(-1)!;
  const c = cur.candidates.find((x) => x.id === staffId);
  if (!c) throw new Error('Cette personne n\'est pas sollicitée à cette étape');
  cur.responses.push({ id: c.id, name: c.name, answer, at: now() });
  if (answer === 'accepte') {
    if (staffId !== 'interim') {
      const v = violations(staffId, r.day, { day: r.day, code: r.code });
      if (v.length) throw new Error(`Affectation impossible : ${v[0]}`);
      setShift(staffId, r.day, r.code, `remplacement:${r.step}`);
    }
    run("UPDATE replacement_requests SET status = 'pourvue', filled_by = ?, filled_at = ?, history = ? WHERE id = ?", c.name, now(), JSON.stringify(history), id);
    sendExternal('push', `Remplacement pourvu par ${c.name} : les autres sollicitations sont retirées`, cur.candidates.filter((x) => x.id !== staffId).map((x) => x.name).join(', ') || '—', id);
  } else run('UPDATE replacement_requests SET history = ? WHERE id = ?', JSON.stringify(history), id);
}

export function replacementView(r: Req) {
  const absent = r.absent_staff_id ? get<{ name: string }>('SELECT name FROM staff WHERE id = ?', r.absent_staff_id)?.name : null;
  return { id: r.id, unit: r.unit, day: r.day, code: r.code, codeLabel: CODES[r.code]?.label, grade: r.grade, absent, reason: r.reason, status: r.status, step: r.step, stepLabel: r.step ? STEPS[r.step] : null, history: JSON.parse(r.history) as Step[], filledBy: r.filled_by, createdAt: r.created_at, filledAt: r.filled_at, minutesToFill: r.filled_at ? Math.round((Date.parse(r.filled_at) - Date.parse(r.created_at)) / 60000) : null };
}

/** Roster grid for a unit over N days, with each person's violations and counters. */
export function roster(unit: string, from: string, days = 14) {
  const to = addDays(from, days - 1);
  const staff = all<Staff>("SELECT * FROM staff WHERE unit = ? ORDER BY CASE grade WHEN 'PH' THEN 0 WHEN 'IDE' THEN 1 ELSE 2 END, name", unit);
  const rows = staff.map((s) => {
    const shifts = all<Shift>('SELECT * FROM shifts WHERE staff_id = ? AND day BETWEEN ? AND ?', s.id, from, to);
    const planned = shifts.reduce((t, x) => t + (CODES[x.code]?.hours ?? 0), 0);
    const viol = new Set<string>();
    for (const x of shifts) if (CODES[x.code]?.work) for (const v of violations(s.id, x.day)) viol.add(v);
    // Last 7 days: hours planned versus hours badged (overtime appears without any spreadsheet).
    const pastFrom = addDays(parisDay(), -7), pastTo = addDays(parisDay(), -1);
    const pastPlanned = all<Shift>('SELECT * FROM shifts WHERE staff_id = ? AND day BETWEEN ? AND ?', s.id, pastFrom, pastTo).reduce((t, x) => t + (CODES[x.code]?.hours ?? 0), 0);
    return { id: s.id, name: s.name, grade: s.grade, quota: s.quota, shifts: Object.fromEntries(shifts.map((x) => [x.day, x.code])), plannedHours: planned, pastPlanned, pastWorked: workedHours(s.id, pastFrom, pastTo), violations: [...viol] };
  });
  const requests = all<Req>('SELECT * FROM replacement_requests WHERE unit = ? AND day BETWEEN ? AND ? ORDER BY created_at DESC', unit, addDays(from, -14), to).map(replacementView);
  const pool = all<Staff>("SELECT * FROM staff WHERE unit IN ('POOL','VACATAIRES') ORDER BY unit, name").map((s) => ({ id: s.id, name: s.name, grade: s.grade, unit: s.unit }));
  return { unit, from, days: Array.from({ length: days }, (_, i) => addDays(from, i)), staff: rows, requests, pool, codes: CODES, rules: RULES, steps: STEPS };
}

/** Hours actually worked, from badge in/out pairs (no spreadsheet count). */
export function workedHours(staffId: string, from: string, to: string) {
  const ev = all<{ at: string; kind: string }>('SELECT at, kind FROM time_events WHERE staff_id = ? AND at BETWEEN ? AND ? ORDER BY at', staffId, parisISO(from, 0), parisISO(addDays(to, 1), 0));
  let h = 0, start: number | null = null;
  for (const e of ev) { if (e.kind === 'entree') start = Date.parse(e.at); else if (start !== null) { h += (Date.parse(e.at) - start) / 3_600_000; start = null; } }
  return Math.round(h * 10) / 10;
}

/** Doctors' half-days per week (J = 2, G = 24 h on call = 4 here, simplified) against the obligation. */
export function medicalTime(unit: string, weekStart: string) {
  const docs = all<Staff>("SELECT * FROM staff WHERE unit = ? AND grade = 'PH'", unit);
  return docs.map((d) => {
    const shifts = all<Shift>('SELECT * FROM shifts WHERE staff_id = ? AND day BETWEEN ? AND ?', d.id, weekStart, addDays(weekStart, 6));
    const halfDays = shifts.reduce((t, s) => t + (s.code === 'J' || s.code === 'JM' ? 2 : s.code === 'N' ? 2 : s.code === 'M' || s.code === 'S' ? 1 : 0), 0);
    return { name: d.name, halfDays, obligation: MEDICAL_HALF_DAYS, tta: Math.max(0, halfDays - MEDICAL_HALF_DAYS) };
  });
}
