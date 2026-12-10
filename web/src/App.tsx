import { useEffect, useState } from 'react';
import { api, Card, Empty, fmtDateTime, go, toastError, Toaster, useApi, useRoute } from './ui.tsx';
import { PatientsPage, PatientPage } from './pages/patients.tsx';
import { EncounterPage, DocumentPage } from './pages/encounter.tsx';
import { BedsPage } from './pages/beds.tsx';
import { AutomationPage, BoardPage, IdentityVigilancePage, SecurityPage, TasksList } from './pages/misc.tsx';

export type Me = { id: string; username: string; display_name: string; role: string; roleLabel: string; unit: string | null; perms: string[]; hospital: string };
export const can = (me: Me, p: string) => me.perms.includes(p);

function Login({ onLogged }: { onLogged: () => void }) {
  const users = useApi<{ username: string; display_name: string; role: string; roleLabel: string; unit: string | null }[]>('/api/demo-users');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('demo');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { await api('/api/login', 'POST', { username, password }); onLogged(); } catch (e) { toastError(e); } finally { setBusy(false); }
  };
  return (
    <div className="login">
      <div className="login-box">
        <div className="row">
          <img src="/favicon.svg" width={40} height={40} alt="" />
          <div><h1>Plateforme hospitalière unifiée</h1><p className="sub">Preuve de concept — un seul dossier, des tâches administratives automatisées, une IA souveraine.</p></div>
        </div>
        <div className="alert info" style={{ marginTop: 14 }}>
          Démonstration : choisissez un profil (mot de passe <b>demo</b>). En production, la connexion se fait par <b>Pro Santé Connect</b> (e-CPS ou carte CPS), conformément à la PGSSI-S. Toutes les données sont fictives ; la démonstration en ligne se réinitialise régulièrement.
        </div>
        <div className="personas">
          {users.data?.map((u) => (
            <button key={u.username} className={`persona ${username === u.username ? 'on' : ''}`} onClick={() => setUsername(u.username)} onDoubleClick={() => { setUsername(u.username); }}>
              <b>{u.display_name}</b>
              <span>{u.roleLabel}{u.unit ? ` · ${u.unit}` : ''}</span>
            </button>
          ))}
        </div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <input style={{ maxWidth: 220 }} placeholder="Identifiant" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
          <input style={{ maxWidth: 220 }} type="password" placeholder="Mot de passe" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          <button className="btn" disabled={!username || busy}>Se connecter</button>
        </form>
      </div>
      <Toaster />
    </div>
  );
}

function Nav({ me, path }: { me: Me; path: string }) {
  const tasks = useApi<any[]>('/api/tasks', [path]);
  const items: [string, string, boolean, number?][] = [
    ['#/', 'Accueil', true, tasks.data?.length],
    ['#/patients', 'Patients et admissions', can(me, 'patient.read')],
    ['#/urgences', 'Urgences', can(me, 'patient.read') && (me.unit === 'URG' || me.unit === null) && me.role !== 'rssi'],
    ['#/service', 'Patients du service', can(me, 'patient.read') && me.role !== 'accueil'],
    ['#/lits', 'Lits et flux', can(me, 'bed.read')],
    ['#/identitovigilance', 'Identitovigilance', can(me, 'patient.merge')],
    ['#/automatisation', 'Automatisation et IA', true],
    ['#/securite', 'Sécurité et audit', can(me, 'audit.read')],
  ];
  return (
    <nav className="nav">
      {items.filter((i) => i[2]).map(([href, label, , count]) => {
        const active = href === '#/' ? path === '/' : `#${path}`.startsWith(href);
        return <a key={href} href={href} className={active ? 'active' : ''}>{label}{count ? <span className="count">{count}</span> : null}</a>;
      })}
    </nav>
  );
}

function Home({ me }: { me: Me }) {
  const m = useApi<any>('/api/metrics');
  const cap = useApi<any>(can(me, 'bed.read') ? '/api/beds/capacity' : null);
  const d = m.data;
  const libres = cap.data?.units.reduce((a: number, u: any) => a + u.libres, 0);
  const ouverts = cap.data?.units.reduce((a: number, u: any) => a + u.ouverts, 0);
  return (
    <>
      <div className="topbar">
        <div><h1>Bonjour {me.display_name.split(' ')[0]}</h1><p className="sub">{me.roleLabel}{me.unit ? ` · ${me.unit}` : ''} — {me.hospital}</p></div>
      </div>
      {d && (
        <div className="tiles">
          <div className="tile" title="Champs d'identité, de couverture et de séjour réutilisés automatiquement dans les documents au lieu d'être ressaisis"><div className="v">{d.fieldsReused}</div><div className="l">saisies évitées (champs pré-remplis)</div></div>
          <div className="tile"><div className="v">{d.documentsGenerated}</div><div className="l">documents générés depuis le dossier</div></div>
          <div className="tile" title="Obligation de remise le jour de la sortie (art. R1112-1-2 CSP)"><div className="v">{d.lettersSameDayRate ?? '—'}{d.lettersSameDayRate !== null ? ' %' : ''}</div><div className="l">lettres de liaison remises le jour J</div></div>
          <div className="tile"><div className="v">{d.insQualifiedRate ?? '—'} %</div><div className="l">identités qualifiées (INS)</div></div>
          <div className="tile"><div className="v">{d.openDuplicates}</div><div className="l">doublons suspectés à traiter</div></div>
          {libres !== undefined && <div className="tile"><div className="v">{libres}/{ouverts}</div><div className="l">lits libres / lits ouverts</div></div>}
          <div className="tile" title="Délai moyen entre le départ du patient et le lit de nouveau disponible"><div className="v">{d.bedTurnaroundMinutes ?? '—'} min</div><div className="l">délai départ → lit prêt</div></div>
          <div className="tile"><div className="v">{d.automationRuns}</div><div className="l">actions automatisées tracées</div></div>
        </div>
      )}
      <div className="grid2">
        <Card title="Mes tâches" actions={<a href="#/automatisation" className="small">Voir l'activité des agents</a>}>
          <TasksList me={me} />
        </Card>
        <QuickActions me={me} />
      </div>
    </>
  );
}

function QuickActions({ me }: { me: Me }) {
  const wf = useApi<any[]>('/api/workflows');
  const actions: [string, string, boolean][] = [
    ['#/patients/nouveau', 'Admettre un patient (carte Vitale, saisie assistée)', can(me, 'patient.write')],
    ['#/urgences', 'Tableau des urgences', can(me, 'patient.read') && (me.unit === 'URG' || me.unit === null)],
    ['#/service', 'Patients de mon service', can(me, 'clinical.read')],
    ['#/lits', 'Carte des lits et flotte connectée', can(me, 'bed.read')],
    ['#/identitovigilance', 'Traiter les doublons', can(me, 'patient.merge')],
    ['#/securite', 'Vérifier le journal d\'audit', can(me, 'audit.read')],
  ];
  return (
    <div>
      <Card title="Accès rapides">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {actions.filter((a) => a[2]).map(([h, l]) => <a key={h} className="btn ghost" href={h}>{l}</a>)}
        </div>
      </Card>
      <Card title="Dernières actions automatisées">
        {wf.data?.length ? wf.data.slice(0, 6).map((r) => (
          <div key={r.id} className="small" style={{ marginBottom: 8 }}>
            <b>{r.workflow}</b> <span className="muted">· {fmtDateTime(r.at)}</span>
            <div className="muted">{r.steps.map((s: any) => s.step).join(' → ')}</div>
          </div>
        )) : <Empty>Aucune action pour le moment.</Empty>}
      </Card>
    </div>
  );
}

export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [checked, setChecked] = useState(false);
  const { path, parts } = useRoute();
  const loadMe = async () => {
    try { setMe(await api<Me>('/api/me')); } catch { setMe(null); } finally { setChecked(true); }
  };
  useEffect(() => { void loadMe(); }, []);
  useEffect(() => {
    const f = () => setMe(null);
    window.addEventListener('shf:logout', f);
    return () => window.removeEventListener('shf:logout', f);
  }, []);
  if (!checked) return null;
  if (!me) return <Login onLogged={() => { go('/'); void loadMe(); }} />;

  let page;
  const [a, b] = parts;
  if (!a) page = <Home me={me} />;
  else if (a === 'patients' && b) page = <PatientPage me={me} id={b} key={b} />;
  else if (a === 'patients') page = <PatientsPage me={me} />;
  else if (a === 'sejours' && b) page = <EncounterPage me={me} id={b} key={b} />;
  else if (a === 'documents' && b) page = <DocumentPage me={me} id={b} key={b} />;
  else if (a === 'urgences') page = <BoardPage me={me} unit="URG" />;
  else if (a === 'service') page = <BoardPage me={me} unit={b ?? me.unit ?? 'MED'} chooser />;
  else if (a === 'lits') page = <BedsPage me={me} />;
  else if (a === 'identitovigilance') page = <IdentityVigilancePage me={me} />;
  else if (a === 'automatisation') page = <AutomationPage me={me} />;
  else if (a === 'securite') page = <SecurityPage me={me} />;
  else page = <Empty>Page introuvable.</Empty>;

  return (
    <div className="layout">
      <aside className="side">
        <div className="brand"><img className="brand-logo" src="/favicon.svg" alt="" /><div>Plateforme hospitalière<small>{me.hospital}</small></div></div>
        <Nav me={me} path={path} />
        <div className="side-foot">
          <div><b>{me.display_name}</b></div>
          <div>{me.roleLabel}{me.unit ? ` · ${me.unit}` : ''}</div>
          <button className="btn ghost small" style={{ marginTop: 8 }} onClick={async () => { await api('/api/logout', 'POST', {}).catch(() => {}); setMe(null); go('/'); }}>Se déconnecter</button>
        </div>
      </aside>
      <main className="main">{page}</main>
      <Toaster />
    </div>
  );
}
