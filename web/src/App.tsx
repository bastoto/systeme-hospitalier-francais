import { useEffect, useState } from 'react';
import { api, Avatar, BED_COLOR, Card, Empty, fmtTime, go, Icon, Modal, Spinner, Stat, toast, toastError, Toaster, useApi, useRoute } from './ui.tsx';
import type { IconName } from './icons.tsx';
import { PatientsPage, PatientPage } from './pages/patients.tsx';
import { EncounterPage, DocumentPage } from './pages/encounter.tsx';
import { BedsPage } from './pages/beds.tsx';
import { OpinionsPage, PsyPage } from './pages/phase1.tsx';
import { BlocPage, DimPage, OrientationsPage, QualitePage, TransportsPage } from './pages/phase2.tsx';
import { EigsList, ImageriePage, MaternitePage, PharmaciePage, PlanningPage, RcpPage } from './pages/phase3.tsx';
import { AutomationPage, BoardPage, IdentityVigilancePage, SecurityPage, TasksList, TasksPage } from './pages/misc.tsx';

export type Me = { id: string; username: string; display_name: string; role: string; roleLabel: string; unit: string | null; perms: string[]; hospital: string };
export const can = (me: Me, p: string) => me.perms.includes(p);

/* ---------------- Navigation ---------------- */

type NavItem = { key: string; href: string; label: string; short: string; icon: IconName; show: (me: Me) => boolean };
const NAV: NavItem[] = [
  { key: 'home', href: '#/', label: 'Accueil', short: 'Accueil', icon: 'home', show: () => true },
  { key: 'taches', href: '#/taches', label: 'Mes tâches', short: 'Tâches', icon: 'tasks', show: () => true },
  { key: 'patients', href: '#/patients', label: 'Patients et admissions', short: 'Patients', icon: 'users', show: (m) => can(m, 'patient.read') },
  { key: 'urgences', href: '#/urgences', label: 'Urgences', short: 'Urgences', icon: 'siren', show: (m) => can(m, 'patient.read') && (m.unit === 'URG' || m.unit === null) && m.role !== 'rssi' },
  { key: 'service', href: '#/service', label: 'Patients du service', short: 'Service', icon: 'stethoscope', show: (m) => can(m, 'patient.read') && m.role !== 'accueil' },
  { key: 'avis', href: '#/avis', label: 'Avis spécialisés', short: 'Avis', icon: 'message', show: (m) => m.role === 'medecin' && Boolean(m.unit) },
  { key: 'psy', href: '#/psychiatrie', label: 'Soins sans consentement', short: 'Psy', icon: 'scale', show: (m) => m.unit === 'PSY' || ['dim', 'rssi'].includes(m.role) },
  { key: 'lits', href: '#/lits', label: 'Lits et flux', short: 'Lits', icon: 'bed', show: (m) => can(m, 'bed.read') && m.role !== 'assistant_social' },
  { key: 'bloc', href: '#/bloc', label: 'Bloc opératoire', short: 'Bloc', icon: 'scissors', show: (m) => m.unit === 'CHIR' || m.unit === 'BLOC' },
  { key: 'transports', href: '#/transports', label: 'Transports', short: 'Transports', icon: 'truck', show: (m) => can(m, 'transport.order') && m.role !== 'medecin' },
  { key: 'orientations', href: '#/orientations', label: 'Orientations de sortie', short: 'Orientations', icon: 'route', show: (m) => can(m, 'orientation.social') },
  { key: 'dim', href: '#/dim', label: 'Codage et RPU', short: 'Codage', icon: 'list', show: (m) => can(m, 'coding.manage') },
  { key: 'imagerie', href: '#/imagerie', label: 'Imagerie', short: 'Imagerie', icon: 'scan', show: (m) => m.unit === 'IMG' },
  { key: 'pharmacie', href: '#/pharmacie', label: 'Conciliations', short: 'Pharmacie', icon: 'pill', show: (m) => can(m, 'reconcile.manage') },
  { key: 'planning', href: '#/planning', label: 'Planning et remplacements', short: 'Planning', icon: 'calendar', show: (m) => can(m, 'roster.manage') },
  { key: 'rcp', href: '#/rcp', label: 'RCP cancérologie', short: 'RCP', icon: 'ribbon', show: (m) => (can(m, 'rcp.write') && m.unit === 'MED') || (can(m, 'rcp.register') && !m.unit) },
  { key: 'maternite', href: '#/maternite', label: 'Naissances', short: 'Naissances', icon: 'baby', show: (m) => can(m, 'birth.declare') || m.unit === 'MAT' },
  { key: 'qualite', href: '#/qualite', label: 'Indicateurs et qualité', short: 'Qualité', icon: 'chart', show: (m) => can(m, 'quality.read') },
  { key: 'identitovigilance', href: '#/identitovigilance', label: 'Identitovigilance', short: 'Identités', icon: 'shield', show: (m) => can(m, 'patient.merge') },
  { key: 'automatisation', href: '#/automatisation', label: 'Agents et IA', short: 'Agents', icon: 'sparkles', show: () => true },
  { key: 'securite', href: '#/securite', label: 'Sécurité et audit', short: 'Sécurité', icon: 'lock', show: (m) => can(m, 'audit.read') },
];
/** What each role reaches with one thumb tap (bottom bar on phones). */
const PRIMARY: Record<string, string[]> = {
  accueil: ['home', 'patients', 'urgences', 'taches'],
  ioa: ['home', 'urgences', 'patients', 'lits'],
  infirmier: ['home', 'psy', 'service', 'lits', 'taches'],
  medecin: ['home', 'urgences', 'psy', 'bloc', 'imagerie', 'service', 'avis', 'taches'],
  secretaire: ['home', 'psy', 'bloc', 'transports', 'patients', 'taches'],
  gestionnaire_lits: ['home', 'lits', 'transports', 'taches'],
  identitovigilance: ['home', 'identitovigilance', 'patients', 'taches'],
  dim: ['home', 'dim', 'qualite', 'service'],
  rssi: ['home', 'securite', 'qualite', 'taches'],
  cadre: ['home', 'planning', 'bloc', 'lits', 'taches'],
  qualite: ['home', 'qualite', 'taches'],
  assistant_social: ['home', 'orientations', 'patients', 'taches'],
  pharmacien: ['home', 'pharmacie', 'patients', 'taches'],
  sage_femme: ['home', 'maternite', 'service', 'taches'],
};
const TITLES: Record<string, string> = { '': 'Accueil', taches: 'Mes tâches', patients: 'Patients', sejours: 'Séjour', documents: 'Document', urgences: 'Urgences', service: 'Service', lits: 'Lits et flux', avis: 'Avis', psychiatrie: 'Psychiatrie', identitovigilance: 'Identitovigilance', automatisation: 'Agents et IA', securite: 'Sécurité', bloc: 'Bloc opératoire', transports: 'Transports', orientations: 'Orientations', dim: 'Codage et RPU', qualite: 'Qualité', planning: 'Planning', pharmacie: 'Pharmacie', imagerie: 'Imagerie', rcp: 'RCP', maternite: 'Maternité' };
const isActive = (href: string, path: string) => (href === '#/' ? path === '/' : `#${path}`.startsWith(href) || (href === '#/patients' && path.startsWith('/sejours')));

/* ---------------- Login ---------------- */

function Login({ onLogged }: { onLogged: () => void }) {
  const users = useApi<{ username: string; display_name: string; role: string; roleLabel: string; unit: string | null }[]>('/api/demo-users');
  const [pending, setPending] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const login = async (u: string, p: string) => {
    setPending(u);
    try { await api('/api/login', 'POST', { username: u, password: p }); onLogged(); } catch (e) { toastError(e); } finally { setPending(null); }
  };
  return (
    <div className="login">
      <div className="login-hero">
        <div className="row" style={{ position: 'relative', zIndex: 1 }}>
          <span className="logo" style={{ background: 'rgba(255,255,255,.18)', boxShadow: 'none' }}><Icon name="hospital" size={20} /></span>
          <b>Plateforme hospitalière</b>
        </div>
        <h1>Moins d'administratif,<br />plus de soin.</h1>
        <p>Un dossier unique, des documents pré-remplis, des agents qui préparent le travail répétitif et une IA souveraine hébergée à l'hôpital.</p>
        <div className="points">
          <div><Icon name="userPlus" />Identité saisie une seule fois, réutilisée partout</div>
          <div><Icon name="sparkles" />Agents et IA Mistral, toujours validés par un professionnel</div>
          <div><Icon name="bed" />Lits et flux en temps réel, prêts pour les lits connectés</div>
          <div><Icon name="shield" />Chiffrement par enregistrement, accès tracés et vérifiables</div>
        </div>
      </div>
      <div className="login-main">
        <div className="login-card">
          <h2 style={{ fontSize: 19 }}>Choisissez un profil de démonstration</h2>
          <p className="muted small" style={{ marginTop: 6 }}>Un appui suffit. Données entièrement fictives ; la démonstration en ligne se réinitialise régulièrement. En production, la connexion passe par Pro Santé Connect (e-CPS ou carte CPS).</p>
          <div className="personas">
            {!users.data && <div className="row" style={{ padding: 12 }}><Spinner /><span className="muted small">Chargement des profils…</span></div>}
            {users.data?.map((u) => (
              <button key={u.username} className="persona" disabled={Boolean(pending)} onClick={() => void login(u.username, 'demo')}>
                <Avatar name={u.display_name} />
                <div className="pm" style={{ minWidth: 0 }}><b>{u.display_name}</b><span>{u.roleLabel}{u.unit ? ` · ${u.unit}` : ''}</span></div>
                <span className="go">{pending === u.username ? <Spinner /> : <Icon name="chevronRight" size={18} />}</span>
              </button>
            ))}
          </div>
          <button className="btn ghost small" onClick={() => setManual(!manual)}><Icon name="key" size={16} />Connexion avec identifiant</button>
          {manual && (
            <form className="stack" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); void login(username, password); }}>
              <input placeholder="Identifiant" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" />
              <input type="password" placeholder="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              <button className="btn primary" disabled={!username || Boolean(pending)}>Se connecter</button>
            </form>
          )}
        </div>
      </div>
      <Toaster />
    </div>
  );
}

/* ---------------- Home ---------------- */

const ROLE_ACTIONS: Record<string, [string, string, IconName][]> = {
  accueil: [['#/patients/nouveau', 'Nouvelle admission', 'userPlus'], ['#/urgences', 'Urgences', 'siren']],
  ioa: [['#/urgences', 'Tableau des urgences', 'siren'], ['#/patients/nouveau', 'Admettre', 'userPlus']],
  infirmier: [['#/service', 'Mes patients', 'stethoscope'], ['#/lits', 'Lits', 'bed']],
  medecin: [['#/urgences', 'Urgences', 'siren'], ['#/service', 'Mon service', 'stethoscope'], ['#/avis', 'Avis demandés', 'message']],
  secretaire: [['#/taches', 'Courriers à traiter', 'file'], ['#/patients', 'Patients', 'users']],
  gestionnaire_lits: [['#/lits', 'Carte des lits', 'bed'], ['#/service', 'Services', 'stethoscope']],
  identitovigilance: [['#/identitovigilance', 'Doublons', 'merge'], ['#/patients', 'Patients', 'users']],
  dim: [['#/dim', 'Codage et RPU', 'list'], ['#/qualite', 'Indicateurs', 'chart']],
  rssi: [['#/securite', 'Journal d\'audit', 'lock'], ['#/automatisation', 'Agents', 'sparkles']],
  cadre: [['#/planning', 'Planning', 'calendar'], ['#/taches', 'Mes tâches', 'tasks']],
  qualite: [['#/qualite', 'Indicateurs', 'chart'], ['#/taches', 'Mes tâches', 'tasks']],
  assistant_social: [['#/orientations', 'Orientations', 'route'], ['#/taches', 'Mes tâches', 'tasks']],
  pharmacien: [['#/pharmacie', 'Conciliations', 'pill'], ['#/patients', 'Patients', 'users']],
  sage_femme: [['#/maternite', 'Naissances', 'baby'], ['#/service/MAT', 'Maternité', 'stethoscope']],
};

function Home({ me }: { me: Me }) {
  const m = useApi<any>('/api/metrics');
  const cap = useApi<any>(can(me, 'bed.read') ? '/api/beds/capacity' : null);
  const wf = useApi<any[]>('/api/workflows');
  const d = m.data;
  const hour = new Date().getHours();
  const d0 = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const today = d0.charAt(0).toUpperCase() + d0.slice(1);
  return (
    <>
      <section className="hero">
        <div className="xs" style={{ opacity: .85, position: 'relative' }}>{today}</div>
        <h1 style={{ position: 'relative' }}>{hour < 18 ? 'Bonjour' : 'Bonsoir'} {me.display_name.split(' ')[0]}</h1>
        <p style={{ position: 'relative' }}>{me.roleLabel}{me.unit ? ` · ${me.unit}` : ''} — {me.hospital}</p>
        <div className="hero-actions">
          {(ROLE_ACTIONS[me.role] ?? []).map(([h, l, ic], i) => <a key={h} className={`btn ${i === 0 ? 'solid' : ''}`} href={h}><Icon name={ic} size={18} />{l}</a>)}
        </div>
      </section>
      {d && (
        <div className="stats">
          <Stat icon="zap" value={d.fieldsReused} label="saisies évitées (champs pré-remplis)" title="Champs réutilisés automatiquement dans les documents au lieu d'être ressaisis" />
          <Stat icon="file" tone="accent" value={d.documentsGenerated} label="documents générés depuis le dossier" />
          <Stat icon="send" tone="ok" value={d.lettersSameDayRate !== null ? `${d.lettersSameDayRate} %` : '—'} label="lettres de liaison remises le jour J" title="Obligation de remise le jour de la sortie (art. R1112-1-2 CSP)" />
          <Stat icon="shield" tone="ok" value={`${d.insQualifiedRate ?? '—'} %`} label="identités qualifiées (INS)" />
          <Stat icon="merge" tone={d.openDuplicates ? 'warn' : undefined} value={d.openDuplicates} label="doublons suspectés à traiter" />
          <Stat icon="clock" value={d.bedTurnaroundMinutes !== null ? `${d.bedTurnaroundMinutes} min` : '—'} label="délai départ → lit prêt" />
          <Stat icon="activity" tone="accent" value={d.automationRuns} label="actions automatisées tracées" />
          <Stat icon="users" value={d.activeStays} label="séjours en cours" />
        </div>
      )}
      <div className="grid-side">
        <div>
          <Card title="Mes tâches" icon="tasks" actions={<a className="btn ghost small" href="#/taches">Tout voir</a>}>
            <TasksList me={me} limit={6} />
          </Card>
        </div>
        <div>
          {cap.data && (
            <Card title="Occupation des lits" icon="bed" actions={<a className="btn ghost small" href="#/lits">Carte</a>}>
              {cap.data.units.map((u: any) => {
                const total = Math.max(1, u.ouverts);
                const seg = (n: number, c: string) => <i style={{ width: `${(n / total) * 100}%`, background: c }} />;
                return (
                  <div key={u.unit} style={{ marginBottom: 14 }}>
                    <div className="row" style={{ marginBottom: 6 }}><b className="small">{u.name}</b><span className="spacer" /><span className="small muted"><b style={{ color: 'var(--libre)' }}>{u.libres}</b> libres / {u.ouverts}</span></div>
                    <div className="bar">{seg(u.occupes + u.reserves, BED_COLOR.occupe)}{seg(u.sortiesPrevues, BED_COLOR.sortie_prevue)}{seg(u.liberes + u.nettoyage, BED_COLOR.nettoyage)}</div>
                  </div>
                );
              })}
              <div className="legend"><span><i style={{ background: BED_COLOR.occupe }} />Occupés</span><span><i style={{ background: BED_COLOR.sortie_prevue }} />Sorties prévues</span><span><i style={{ background: BED_COLOR.nettoyage }} />À nettoyer</span><span><i style={{ background: '#e9eef5' }} />Libres</span></div>
            </Card>
          )}
          <Card title="Activité des agents" icon="sparkles" actions={<a className="btn ghost small" href="#/automatisation">Détail</a>}>
            {wf.data?.length ? wf.data.slice(0, 5).map((r) => (
              <div key={r.id} className="task">
                <span className="li-ic" style={{ width: 34, height: 34, background: 'var(--accent-soft)', color: 'var(--accent)' }}><Icon name="zap" size={16} /></span>
                <div className="body"><div className="t small">{r.workflow}</div><div className="detail">{r.steps.map((s: any) => s.step).join(' → ')}</div></div>
                <span className="xs muted">{fmtTime(r.at)}</span>
              </div>
            )) : <Empty>Aucune action pour le moment.</Empty>}
          </Card>
        </div>
      </div>
    </>
  );
}

/* ---------------- Shell ---------------- */

function Shell({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const { path, parts } = useRoute();
  const tasks = useApi<any[]>('/api/tasks', [path]);
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [path]);
  const items = NAV.filter((n) => n.show(me));
  const primaryKeys = (PRIMARY[me.role] ?? ['home']).filter((k) => items.some((i) => i.key === k)).slice(0, 4);
  const primary = primaryKeys.map((k) => items.find((i) => i.key === k)!);
  const rest = items.filter((i) => !primaryKeys.includes(i.key));
  const count = tasks.data?.length ?? 0;
  const badge = (key: string) => (key === 'taches' || key === 'home') && count ? count : 0;

  let page;
  const [a, b] = parts;
  if (!a) page = <Home me={me} />;
  else if (a === 'taches') page = <TasksPage me={me} />;
  else if (a === 'patients' && b) page = <PatientPage me={me} id={b} key={b} />;
  else if (a === 'patients') page = <PatientsPage me={me} />;
  else if (a === 'sejours' && b) page = <EncounterPage me={me} id={b} key={b} />;
  else if (a === 'documents' && b) page = <DocumentPage me={me} id={b} key={b} />;
  else if (a === 'urgences') page = <BoardPage me={me} unit="URG" />;
  else if (a === 'service') page = <BoardPage me={me} unit={b ?? (me.unit && me.unit !== 'URG' ? me.unit : 'MED')} chooser key={b ?? 'default'} />;
  else if (a === 'lits') page = <BedsPage me={me} />;
  else if (a === 'avis') page = <OpinionsPage me={me} />;
  else if (a === 'psychiatrie') page = <PsyPage me={me} id={b} key={b ?? 'list'} />;
  else if (a === 'bloc') page = <BlocPage me={me} />;
  else if (a === 'transports') page = <TransportsPage me={me} />;
  else if (a === 'orientations') page = <OrientationsPage />;
  else if (a === 'dim') page = <DimPage me={me} />;
  else if (a === 'qualite') page = <QualitePage me={me} extra={<EigsList me={me} />} />;
  else if (a === 'imagerie') page = <ImageriePage me={me} />;
  else if (a === 'pharmacie') page = <PharmaciePage />;
  else if (a === 'planning') page = <PlanningPage />;
  else if (a === 'rcp') page = <RcpPage me={me} />;
  else if (a === 'maternite') page = <MaternitePage me={me} />;
  else if (a === 'identitovigilance') page = <IdentityVigilancePage me={me} />;
  else if (a === 'automatisation') page = <AutomationPage me={me} />;
  else if (a === 'securite') page = <SecurityPage me={me} />;
  else page = <Empty icon="alert">Page introuvable.</Empty>;

  const deep = ['sejours', 'documents'].includes(a ?? '') || ((a === 'patients' || a === 'psychiatrie') && b);
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand"><span className="logo"><Icon name="hospital" size={19} /></span><div>Plateforme hospitalière<small>{me.hospital}</small></div></div>
        <nav className="nav">
          {items.map((n) => (
            <a key={n.key} href={n.href} className={isActive(n.href, path) ? 'active' : ''}>
              <Icon name={n.icon} size={19} /><span className="label">{n.label}</span>{badge(n.key) && n.key === 'taches' ? <span className="count">{badge(n.key)}</span> : null}
            </a>
          ))}
        </nav>
        <div className="side-user">
          <Avatar name={me.display_name} size="sm" />
          <div className="um" style={{ minWidth: 0 }}><b>{me.display_name}</b><span>{me.roleLabel}{me.unit ? ` · ${me.unit}` : ''}</span></div>
          <button onClick={onLogout} title="Se déconnecter" aria-label="Se déconnecter"><Icon name="logout" size={18} /></button>
        </div>
      </aside>

      <header className="topbar">
        {deep ? <button className="iconbtn" onClick={() => history.back()} aria-label="Retour"><Icon name="chevronLeft" /></button> : <span className="logo"><Icon name="hospital" size={18} /></span>}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="title">{TITLES[a ?? ''] ?? 'Plateforme'}</div>
          <div className="sub">{me.hospital}</div>
        </div>
        <button className="iconbtn" onClick={() => setMore(true)} aria-label="Compte et menu"><Avatar name={me.display_name} size="sm" /></button>
      </header>

      <main className="content">{page}</main>

      <nav className="bottomnav" aria-label="Navigation principale">
        {primary.map((n) => (
          <a key={n.key} href={n.href} className={isActive(n.href, path) ? 'active' : ''}>
            <Icon name={n.icon} size={22} />{n.short}{badge(n.key) && n.key === 'taches' ? <span className="dot">{badge(n.key)}</span> : null}
          </a>
        ))}
        <button onClick={() => setMore(true)} aria-label="Plus"><Icon name="grid" size={22} />Plus</button>
      </nav>

      {more && (
        <Modal title="Menu" onClose={() => setMore(false)}>
          <div className="row" style={{ marginBottom: 14 }}>
            <Avatar name={me.display_name} size="lg" />
            <div><b>{me.display_name}</b><div className="small muted">{me.roleLabel}{me.unit ? ` · ${me.unit}` : ''}</div></div>
          </div>
          <div className="list">
            {(rest.length ? rest : items).map((n) => <a key={n.key} className="li click" href={n.href}><span className="li-ic"><Icon name={n.icon} size={19} /></span><div className="body"><div className="t">{n.label}</div></div><Icon name="chevronRight" size={18} className="chev" /></a>)}
          </div>
          <button className="btn ghost block" style={{ marginTop: 14 }} onClick={onLogout}><Icon name="logout" size={18} />Se déconnecter</button>
        </Modal>
      )}
      <Toaster />
    </div>
  );
}

export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [checked, setChecked] = useState(false);
  const loadMe = async () => {
    try { setMe(await api<Me>('/api/me')); return true; } catch { setMe(null); return false; } finally { setChecked(true); }
  };
  useEffect(() => { void loadMe(); }, []);
  useEffect(() => {
    const f = () => { setMe((cur) => { if (cur) setTimeout(() => toast('Session expirée : reconnectez-vous.'), 50); return null; }); };
    window.addEventListener('shf:logout', f);
    return () => window.removeEventListener('shf:logout', f);
  }, []);
  if (!checked) return <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center' }}><Spinner /></div>;
  if (!me) {
    return <Login onLogged={async () => {
      go('/');
      if (!(await loadMe())) toastError(new Error('Connexion réussie mais session introuvable : réessayez dans un instant.'));
    }} />;
  }
  const logout = async () => { await api('/api/logout', 'POST', {}).catch(() => {}); setMe(null); go('/'); };
  return <Shell me={me} onLogout={logout} />;
}
