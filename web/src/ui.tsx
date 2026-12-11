import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './icons.tsx';

export { Icon };

/* ---------- API client ---------- */

export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: { 'x-requested-with': 'shf', ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/api/login' && path !== '/api/me') window.dispatchEvent(new Event('shf:logout'));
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

export function useMedia(query: string) {
  const [m, setM] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const f = () => setM(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [query]);
  return m;
}
export const useIsDesktop = () => useMedia('(min-width: 1024px)');

/* ---------- Routing (hash based) ---------- */

export function useRoute() {
  const [hash, setHash] = useState(window.location.hash || '#/');
  useEffect(() => {
    const f = () => { setHash(window.location.hash || '#/'); window.scrollTo(0, 0); };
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
  return t ? <div className={`toast ${t.err ? 'err' : ''}`} role="status"><Icon name={t.err ? 'alert' : 'check'} size={18} />{t.m}</div> : null;
}

/* ---------- Formatting ---------- */

export const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString('fr-FR') : '—');
export const fmtDateTime = (s?: string | null) => (s ? new Date(s).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : '—');
export const fmtTime = (s?: string | null) => (s ? new Date(s).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—');
export function since(s?: string | null) {
  if (!s) return '—';
  const m = Math.max(0, Math.round((Date.now() - Date.parse(s)) / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h ${String(m % 60).padStart(2, '0')}` : `${Math.floor(h / 24)} j`;
}
export const age = (birth: string) => Math.floor((Date.now() - Date.parse(birth)) / 31_557_600_000);
export const initials = (name?: string | null) => (name ?? '?').split(/[\s-]+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase();

const PALETTE = ['#0e7490', '#4f46e5', '#0f766e', '#b45309', '#be185d', '#1d4ed8', '#7c3aed', '#15803d', '#c2410c'];
export function colorFor(key: string) {
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/* ---------- Domain labels and badges ---------- */

const ID_STATUS: Record<string, [string, string]> = {
  provisoire: ['Provisoire', 'danger'], recuperee: ['Récupérée', 'warn'], validee: ['Validée', 'info'], qualifiee: ['Qualifiée', 'ok'],
};
export function IdStatus({ s }: { s: string }) {
  const [l, c] = ID_STATUS[s] ?? [s, ''];
  return <span className={`badge ${c}`} title="Statut de l'identité selon le Référentiel National d'Identitovigilance"><span className="dotc" />Identité {l.toLowerCase()}</span>;
}
export function Tri({ level, lg }: { level?: string | null; lg?: boolean }) {
  return <span className={`tri tri-${level ?? 'none'} ${lg ? 'lg' : ''}`} title="Échelle de tri FRENCH">{level ?? '—'}</span>;
}
export const BED_LABEL: Record<string, string> = { libre: 'Libre', reserve: 'Réservé', occupe: 'Occupé', sortie_prevue: 'Sortie prévue', libere: 'Libéré · à nettoyer', nettoyage: 'Nettoyage en cours' };
export const BED_COLOR: Record<string, string> = { libre: 'var(--libre)', reserve: 'var(--reserve)', occupe: 'var(--occupe)', sortie_prevue: 'var(--sortie_prevue)', libere: 'var(--libere)', nettoyage: 'var(--nettoyage)' };
export const CAPACITY_LABEL: Record<string, string> = { ouvert: 'Ouvert', ferme_personnel: 'Fermé (personnel)', ferme_travaux: 'Fermé (travaux)', supplementaire: 'Supplémentaire' };
export const ENC_STATUS: Record<string, string> = { attente: 'En attente de tri', en_cours: 'En cours', sortie_prevue: 'Sortie prévue', sorti: 'Sorti' };
export const DOC_STATUS: Record<string, [string, string]> = { brouillon: ['Brouillon', 'warn'], valide: ['Validé', 'ok'], envoye: ['Envoyé', 'brand'] };

/* ---------- Layout components ---------- */

export function PageHeader({ title, sub, actions, back }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; back?: string }) {
  return (
    <div className="page-head">
      {back && <a className="iconbtn only-desktop" href={back} aria-label="Retour"><Icon name="chevronLeft" /></a>}
      <div className="titles"><h1>{title}</h1>{sub && <div className="sub">{sub}</div>}</div>
      {actions && <div className="actions">{actions}</div>}
    </div>
  );
}

export function Card({ title, icon, children, actions, flush, className }: { title?: ReactNode; icon?: IconName; children: ReactNode; actions?: ReactNode; flush?: boolean; className?: string }) {
  return (
    <section className={`card ${flush ? 'flush' : ''} ${className ?? ''}`}>
      {(title || actions) && (
        <div className="card-head">
          {icon && <span className="chip-icon"><Icon name={icon} size={18} /></span>}
          {title && <h2>{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ icon, value, label, tone, title }: { icon: IconName; value: ReactNode; label: string; tone?: 'accent' | 'warn' | 'ok' | 'danger'; title?: string }) {
  return (
    <div className={`stat ${tone ?? ''}`} title={title}>
      <span className="ic"><Icon name={icon} size={18} /></span>
      <div className="v">{value}</div>
      <div className="l">{label}</div>
    </div>
  );
}

export function Avatar({ name, size }: { name: string; size?: 'sm' | 'lg' }) {
  return <span className={`avatar ${size ?? ''}`} style={{ background: colorFor(name) }} aria-hidden="true">{initials(name)}</span>;
}

export function ListItem({ icon, avatar, title, sub, meta, href, onClick }: { icon?: IconName; avatar?: string; title: ReactNode; sub?: ReactNode; meta?: ReactNode; href?: string; onClick?: () => void }) {
  const inner = (
    <>
      {avatar ? <Avatar name={avatar} /> : icon ? <span className="li-ic"><Icon name={icon} size={19} /></span> : null}
      <div className="body"><div className="t">{title}</div>{sub && <div className="s">{sub}</div>}</div>
      {meta && <div className="meta">{meta}</div>}
      {(href || onClick) && <Icon name="chevronRight" size={18} className="chev" />}
    </>
  );
  if (href) return <a className="li click" href={href}>{inner}</a>;
  if (onClick) return <div className="li click" role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => e.key === 'Enter' && onClick()}>{inner}</div>;
  return <div className="li">{inner}</div>;
}

export type Col<T> = { label: string; render: (row: T) => ReactNode; primary?: boolean; hideMobile?: boolean; width?: string };
/** Table on desktop, stacked cards on phones (labels come from the column headers). */
export function RTable<T>({ cols, rows, onRow, rowKey, empty }: { cols: Col<T>[]; rows: T[]; onRow?: (r: T) => void; rowKey: (r: T) => string; empty?: ReactNode }) {
  if (!rows.length) return <Empty>{empty ?? 'Aucun élément.'}</Empty>;
  return (
    <table className="rt">
      <thead><tr>{cols.map((c) => <th key={c.label} style={{ width: c.width }}>{c.label}</th>)}</tr></thead>
      <tbody>
        {rows.map((r) => (
          <tr key={rowKey(r)} className={onRow ? 'click' : ''} onClick={onRow ? () => onRow(r) : undefined}>
            {cols.map((c) => <td key={c.label} data-label={c.label} className={`${c.primary ? 'primary' : ''} ${c.hideMobile ? 'hide-m' : ''}`}>{c.render(r)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Dialog: bottom sheet on phones, centred panel on larger screens. */
export function Modal({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', f);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', f); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="grab" />
        <div className="sheet-head"><h2>{title}</h2><button className="iconbtn" onClick={onClose} aria-label="Fermer"><Icon name="close" /></button></div>
        {children}
      </div>
    </div>
  );
}
export const Sheet = Modal;

/** Shows what the automation agents did after an action: the core of the "less admin" promise. */
export function Runs({ runs }: { runs?: { workflow: string; steps: { step: string; result: string }[]; status: string }[] | null }) {
  if (!runs?.length) return null;
  return (
    <div className="runs">
      <h4><Icon name="sparkles" size={18} />La plateforme s'est chargée de :</h4>
      {runs.map((r, i) => (
        <div key={i}>
          <b className="small">{r.workflow}</b>
          <ul>{r.steps.map((s, j) => <li key={j}><Icon name="check" size={16} /><span>{s.step} : <span className="muted">{s.result}</span></span></li>)}</ul>
        </div>
      ))}
    </div>
  );
}

export function Field({ label, children, wide, locked, title }: { label: string; children: ReactNode; wide?: boolean; locked?: boolean; title?: string }) {
  return <label className={`f ${wide ? 'wide' : ''} ${locked ? 'locked' : ''}`} title={title}>{label}{children}</label>;
}

export function Empty({ children, icon }: { children: ReactNode; icon?: IconName }) {
  return <div className="empty">{icon && <div><Icon name={icon} size={34} /></div>}<div className="small">{children}</div></div>;
}

export function Spinner() { return <span className="spinner" aria-label="Chargement" />; }

export function useBusy() {
  const [busy, setBusy] = useState(false);
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    try { return await fn(); } catch (e) { toastError(e); return undefined; } finally { setBusy(false); }
  };
  return { busy, run };
}
