import { now, run } from './db.ts';

/**
 * Workflow engine. Domain events trigger automation agents; each run and each of its steps is
 * recorded in workflow_runs so that every automated action is visible and explainable.
 * Agents never take clinical decisions: they prepare, check, pre-fill and route work to humans.
 */
export type Step = { step: string; result: string };
export type Ctx = { actor: string; step: (step: string, result: string) => void };
type Handler = (payload: any, ctx: Ctx) => Promise<void> | void;

const handlers = new Map<string, { name: string; fn: Handler }[]>();

export function on(event: string, name: string, fn: Handler) {
  const list = handlers.get(event) ?? [];
  list.push({ name, fn });
  handlers.set(event, list);
}

export async function emit(event: string, payload: Record<string, unknown>, actor: string) {
  const results: { workflow: string; steps: Step[]; status: string }[] = [];
  for (const h of handlers.get(event) ?? []) {
    const steps: Step[] = [];
    const t0 = Date.now();
    let status = 'ok';
    try {
      await h.fn(payload, { actor, step: (step, result) => steps.push({ step, result }) });
    } catch (e) {
      status = 'erreur';
      steps.push({ step: 'erreur', result: e instanceof Error ? e.message : String(e) });
    }
    if (steps.length) {
      run('INSERT INTO workflow_runs(workflow, trigger_event, ref, steps, status, at, duration_ms) VALUES (?,?,?,?,?,?,?)',
        h.name, event, String(payload.id ?? payload.patientId ?? payload.encounterId ?? payload.bedId ?? ''), JSON.stringify(steps), status, now(), Date.now() - t0);
      results.push({ workflow: h.name, steps, status });
    }
  }
  return results;
}
