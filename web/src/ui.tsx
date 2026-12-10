import { useCallback, useEffect, useState, type ReactNode } from 'react';

/* ---------- API client ---------- */

export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'x-requested-with': 'shf', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/api/login') window.dispatchEvent(new Event('shf:logout'));
  if (!r.ok) throw new Error(j.error ?? `Erreur ${r.status}`);
  return j as T;
}

export function useApi<T = any>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!path) return;
    setLoading(true);
    try { setData(await api<T>(path)); setError(null); } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }, [path]);
  useEffect(() => { void load(); }, [load, ...deps]);
  return { data, error, loading, reload: load, setData };
}

/* ---------- Routing (hash based) ---------- */

export function useRoute() {
  const [hash, setHash] = useState(window.location.hash || '#/');
  useEffect(() => {
    const f = () => setHash(window.location.hash || '#/');
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  const path = hash.slice(1).split('?')[0];
  return { path, parts: path.split('/').filter(Boolean) };
}
export const go = (p: string) => { window.location.hash = p; };

/* ---------- Toasts ---------- */

let pushToast: (m: string, err?: boolean) => void = () => {};
export const toast = (m: string) => pushToast(m);
export const toastError = (e: unknown) => pushToast(e instanceof Error ? e.message : String(e), true);

export function Toaster() {
  const [t, setT] = useState<{ m: string; err?: boolean } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    pushToast = (m, err) => { setT({ m, err }); clearTimeout(timer); timer = setTimeout(() => setT(null), err ? 6000 : 3500); };
  }, []);
  return t ? <div className={`toast ${t.err ? 'err' : ''}`} role="status">{t.m}</div> : null;
}

/* ---------- Small components ---------- */

export const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString('fr-FR') : '—');
export const fmtDateTime = (s?: string | null) => (s ? new Date(s).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
export function since(s?: string | null) {
  if (!s) return '—';
  const m = Math.max(0, Math.round((Date.now() - Date.parse(s)) / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${Math.floor(h / 24)} j`;
}
export const age = (birth: string) => Math.floor((Date.now() - Date.parse(birth)) / 31_557_600_000);

const ID_STATUS: Record<string, [string, string]> = {
  provisoire: ['Identité provisoire', 'danger'], recuperee: ['Identité récupérée', 'warn'], validee: ['Identité validée', 'info'], qualifiee: ['Identité qualifiée', 'ok'],
};
export function IdStatus({ s }: { s: string }) {
  const [l, c] = ID_STATUS[s] ?? [s, ''];
  return <span className={`badge ${c}`} title="Statut selon le Référentiel National d'Identitovigilance">{l}</span>;
}

export function Tri({ level }: { level?: string | null }) {
  return <span className={`tri tri-${level ?? 'none'}`} title="Échelle de tri FRENCH">{level ?? '—'}</span>;
}

export const BED_LABEL: Record<string, string> = { libre: 'Libre', reserve: 'Réservé', occupe: 'Occupé', sortie_prevue: 'Sortie prévue', libere: 'Libéré (à nettoyer)', nettoyage: 'Nettoyage en cours' };
export const CAPACITY_LABEL: Record<string, string> = { ouvert: 'Ouvert', ferme_personnel: 'Fermé (personnel)', ferme_travaux: 'Fermé (travaux)', supplementaire: 'Supplémentaire' };
export const ENC_STATUS: Record<string, string> = { attente: 'En attente de tri', en_cours: 'En cours', sortie_prevue: 'Sortie prévue', sorti: 'Sorti' };

export function Card({ title, children, actions }: { title?: ReactNode; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="card">
      {(title || actions) && <div className="row" style={{ marginBottom: 10 }}>{title && <h2 style={{ margin: 0 }}>{title}</h2>}<div className="spacer" />{actions}</div>}
      {children}
    </section>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="row"><h2 style={{ margin: 0 }}>{title}</h2><div className="spacer" /><button className="btn ghost small" onClick={onClose}>Fermer</button></div>
        <div style={{ marginTop: 12 }}>{children}</div>
      </div>
    </div>
  );
}

/** Shows what the automation agents did after an action: the core of the "less admin" promise. */
export function Runs({ runs }: { runs?: { workflow: string; steps: { step: string; result: string }[]; status: string }[] | null }) {
  if (!runs?.length) return null;
  return (
    <div className="runs">
      <h4>La plateforme s'est chargée de :</h4>
      {runs.map((r, i) => (
        <div key={i}>
          <b className="small">{r.workflow}</b>
          <ul>{r.steps.map((s, j) => <li key={j}>{s.step} : <span className="muted">{s.result}</span></li>)}</ul>
        </div>
      ))}
    </div>
  );
}

export function Field({ label, children, wide, locked, title }: { label: string; children: ReactNode; wide?: boolean; locked?: boolean; title?: string }) {
  return <label className={`f ${wide ? 'wide' : ''} ${locked ? 'locked' : ''}`} title={title}>{label}{children}</label>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="muted" style={{ padding: '10px 0' }}>{children}</p>;
}

export function useBusy() {
  const [busy, setBusy] = useState(false);
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    try { return await fn(); } catch (e) { toastError(e); return undefined; } finally { setBusy(false); }
  };
  return { busy, run };
}
