import { useState } from 'react';
import { api, Card, Empty, fmtDate, fmtDateTime, go, IdStatus, since, toast, Tri, useApi, useBusy, ENC_STATUS } from '../ui.tsx';
import { can, type Me } from '../App.tsx';

/* ---------- Worklist ---------- */

export function TasksList({ me }: { me: Me }) {
  const t = useApi<any[]>('/api/tasks');
  const { busy, run } = useBusy();
  if (!t.data) return null;
  if (!t.data.length) return <Empty>Aucune tâche en attente. La plateforme vous en créera si une action humaine est nécessaire.</Empty>;
  const open = (x: any) => {
    if (x.kind === 'doublon') return go('/identitovigilance');
    if (['validation_lettre', 'transport'].includes(x.kind) && x.ref) return go(`/documents/${x.ref}`);
    if (['bionettoyage', 'conflit_lit'].includes(x.kind)) return go('/lits');
    if (x.encounter_id) return go(`/sejours/${x.encounter_id}`);
    if (x.patient_id) return go(`/patients/${x.patient_id}`);
  };
  return (
    <div>
      {t.data.map((x) => (
        <div key={x.id} className={`task prio-${x.priority}`}>
          <div className="body">
            <a href="#" onClick={(e) => { e.preventDefault(); open(x); }}><b>{x.title}</b></a>
            {x.detail && <div className="detail">{x.detail}</div>}
            <div className="small muted">{x.priority} · il y a {since(x.created_at)} · créée par {x.created_by === 'workflow' ? 'un agent' : x.created_by}</div>
          </div>
          <button className="btn ghost small" disabled={busy} onClick={() => run(async () => { await api(`/api/tasks/${x.id}/done`, 'POST', {}); void t.reload(); })}>Fait</button>
        </div>
      ))}
      <p className="small muted">{me.roleLabel} : tâches de votre rôle.</p>
    </div>
  );
}

/* ---------- Unit boards (ED and wards) ---------- */

export function BoardPage({ me, unit, chooser }: { me: Me; unit: string; chooser?: boolean }) {
  const units = useApi<any[]>('/api/units');
  const list = useApi<any[]>(`/api/encounters?unit=${unit}`, [unit]);
  const rows = list.data ?? [];
  const name = units.data?.find((u) => u.code === unit)?.name ?? unit;
  const order = ['1', '2', '3A', '3B', '4', '5'];
  const sorted = unit === 'URG' ? [...rows].sort((a, b) => (a.status === 'attente' ? -1 : 0) - (b.status === 'attente' ? -1 : 0) || order.indexOf(a.triageLevel ?? '9') - order.indexOf(b.triageLevel ?? '9')) : rows;
  return (
    <>
      <div className="topbar">
        <div><h1>{unit === 'URG' ? 'Tableau des urgences' : `Patients du service — ${name}`}</h1><p className="sub">{rows.length} patient(s) présent(s){unit === 'URG' ? ` · ${rows.filter((r) => r.status === 'attente').length} en attente de tri` : ''}</p></div>
        <div className="row">
          {chooser && <select value={unit} onChange={(e) => go(`/service/${e.target.value}`)} style={{ width: 240 }}>{units.data?.map((u) => <option key={u.code} value={u.code}>{u.name}</option>)}</select>}
          {can(me, 'encounter.create') && <button className="btn" onClick={() => go('/patients/nouveau')}>Nouvelle admission</button>}
        </div>
      </div>
      <Card>
        {rows.length ? (
          <table className="t">
            <thead><tr>{unit === 'URG' && <th>Tri</th>}<th>Patient</th><th>Arrivée</th><th>Motif</th><th>{unit === 'URG' ? 'Box / brancard' : 'Lit'}</th><th>Statut</th><th>Identité</th></tr></thead>
            <tbody>{sorted.map((e) => (
              <tr key={e.id} className="click" onClick={() => go(`/sejours/${e.id}`)}>
                {unit === 'URG' && <td><Tri level={e.triageLevel} /></td>}
                <td><b>{e.patient.name}</b><div className="small muted">{e.patient.age} ans · {e.patient.sex} · {e.patient.ipp}</div></td>
                <td>{fmtDateTime(e.arrivalAt)}<div className="small muted">depuis {since(e.arrivalAt)}</div></td>
                <td>{e.data.reason}</td>
                <td>{e.bedLabel ?? <span className="badge warn">sans lit</span>}</td>
                <td><span className={`badge ${e.status === 'attente' ? 'danger' : e.status === 'sortie_prevue' ? 'warn' : ''}`}>{ENC_STATUS[e.status]}</span>{e.data.dischargePlan && <div className="small muted">{fmtDateTime(e.data.dischargePlan.plannedAt)}</div>}</td>
                <td><IdStatus s={e.patient.status} /></td>
              </tr>))}</tbody>
          </table>
        ) : <Empty>Aucun patient.</Empty>}
      </Card>
    </>
  );
}

/* ---------- Identity vigilance ---------- */

export function IdentityVigilancePage({ me }: { me: Me }) {
  const tasks = useApi<any[]>('/api/tasks');
  const dups = (tasks.data ?? []).filter((t) => t.kind === 'doublon');
  return (
    <>
      <div className="topbar"><div><h1>Identitovigilance</h1><p className="sub">Doublons suspectés par l'agent (index aveugles + similarité), à confirmer par la cellule. Indicateur suivi : doublons traités sous 72 h.</p></div></div>
      {dups.length ? dups.map((t) => <DuplicatePair key={t.id} me={me} task={t} onDone={() => void tasks.reload()} />) : <Card><Empty>Aucun doublon suspecté.</Empty></Card>}
    </>
  );
}

function DuplicatePair({ task, onDone }: { me: Me; task: any; onDone: () => void }) {
  const [a, b] = (task.ref as string).split(':');
  const pa = useApi<any>(`/api/patients/${a}`);
  const pb = useApi<any>(`/api/patients/${b}`);
  const { busy, run } = useBusy();
  if (pa.error || pb.error) return <Card><div className="alert info">Paire déjà traitée. <button className="btn ghost small" onClick={() => run(async () => { await api(`/api/tasks/${task.id}/done`, 'POST', {}); onDone(); })}>Clore</button></div></Card>;
  if (!pa.data || !pb.data) return null;
  const rank = { qualifiee: 3, validee: 2, recuperee: 1, provisoire: 0 } as Record<string, number>;
  const [keep, dup] = rank[pa.data.status] >= rank[pb.data.status] ? [pa.data, pb.data] : [pb.data, pa.data];
  const merge = () => run(async () => { await api('/api/patients/merge', 'POST', { keepId: keep.id, dupId: dup.id }); toast('Identités fusionnées : séjours, documents et données rattachés au dossier de référence'); onDone(); });
  const row = (label: string, f: (x: any) => string | undefined) => {
    const va = f(keep) ?? '—', vb = f(dup) ?? '—';
    return <tr><th>{label}</th><td>{va}</td><td style={{ background: va !== vb ? '#fff4e5' : undefined }}>{vb}</td></tr>;
  };
  return (
    <Card title={task.title} actions={<span className="small muted">{task.detail}</span>}>
      <table className="t">
        <thead><tr><th /><th>Dossier de référence proposé <IdStatus s={keep.status} /></th><th>Doublon <IdStatus s={dup.status} /></th></tr></thead>
        <tbody>
          {row('IPP', (x) => x.ipp)}
          {row('Nom de naissance', (x) => x.identity.birthName)}
          {row('Prénom(s)', (x) => x.identity.givenNames)}
          {row('Date de naissance', (x) => fmtDate(x.identity.birthDate))}
          {row('Sexe', (x) => x.identity.sex)}
          {row('INS', (x) => x.identity.ins?.matricule)}
          {row('Téléphone', (x) => x.identity.phone)}
          {row('Séjours', (x) => String(x.encounters.length))}
          {row('Créé le', (x) => fmtDateTime(x.createdAt))}
        </tbody>
      </table>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn" disabled={busy} onClick={merge}>Fusionner dans le dossier de référence</button>
        <button className="btn ghost" disabled={busy} onClick={() => run(async () => { await api(`/api/tasks/${task.id}/done`, 'POST', {}); toast('Marqué comme deux personnes distinctes'); onDone(); })}>Personnes différentes</button>
      </div>
    </Card>
  );
}

/* ---------- Automation, interoperability and AI ---------- */

const CHANNEL: Record<string, string> = { hl7: 'HL7 v2 (applications existantes)', mssante: 'MSSanté', dmp: 'DMP / Mon espace santé', ror: 'ROR', insi: 'Téléservice INSi', sesam_vitale: 'SESAM-Vitale', cdri: 'CDRi' };

export function AutomationPage({ me }: { me: Me }) {
  const wf = useApi<any[]>('/api/workflows');
  const out = useApi<any[]>('/api/outbox');
  const ai = useApi<any>('/api/ai/status');
  const [tab, setTab] = useState('agents');
  return (
    <>
      <div className="topbar"><div><h1>Automatisation et IA</h1><p className="sub">Chaque action d'un agent est tracée et expliquée. Les agents préparent, contrôlent et transmettent ; les décisions restent humaines.</p></div></div>
      <Card title="IA souveraine (Mistral)" actions={<button className="btn ghost small" onClick={async () => { ai.setData(await api('/api/ai/status?force=1')); }}>Tester la connexion</button>}>
        {ai.data && (ai.data.ok
          ? <div className="alert ok">Modèle joignable sur <span className="mono">{ai.data.endpoint}</span> — modèle configuré : <b>{ai.data.model}</b>. Les données ne quittent pas l'établissement.</div>
          : <div className="alert warn">Aucun modèle Mistral joignable sur <span className="mono">{ai.data.endpoint}</span> ({ai.data.error}). La plateforme fonctionne en <b>mode dégradé</b> : synthèses extractives clairement signalées, extraction par règles. Voir le README pour lancer Ministral ou Mistral Small en local (vLLM, Ollama ou llama.cpp).</div>)}
        <ul className="small">
          <li>Pseudonymisation des identifiants avant tout prompt, même vers le modèle local.</li>
          <li>Contrôles des sorties : sources citées, valeurs numériques et médicaments retrouvés dans le dossier, absence d'allergie contredite.</li>
          <li>Identité, allergies et traitements ne sont jamais générés : ils viennent des données structurées.</li>
          <li>Usage administratif et rédactionnel uniquement : aucune aide à la décision clinique (hors dispositif médical, AI Act : pas de système à haut risque).</li>
        </ul>
      </Card>
      <div className="tabs">
        <button className={tab === 'agents' ? 'on' : ''} onClick={() => setTab('agents')}>Activité des agents</button>
        <button className={tab === 'flux' ? 'on' : ''} onClick={() => setTab('flux')}>Échanges (interopérabilité)</button>
      </div>
      {tab === 'agents' && (
        <Card>
          {wf.data?.map((r) => (
            <div key={r.id} className="task">
              <div className="body">
                <b>{r.workflow}</b> <span className={`badge ${r.status === 'ok' ? 'ok' : 'danger'}`}>{r.status}</span> <span className="small muted">· {r.trigger_event} · {fmtDateTime(r.at)} · {r.duration_ms} ms</span>
                <ul className="small" style={{ margin: '4px 0 0 18px', padding: 0 }}>{r.steps.map((s: any, i: number) => <li key={i}>{s.step} : <span className="muted">{s.result}</span></li>)}</ul>
              </div>
            </div>
          ))}
        </Card>
      )}
      {tab === 'flux' && (
        <Card>
          <p className="small muted" style={{ marginTop: 0 }}>Les services nationaux sont simulés dans la preuve de concept ; chaque connecteur respecte le contrat du service réel pour être remplacé par la version homologuée.</p>
          <table className="t"><thead><tr><th>Date</th><th>Canal</th><th>Destinataire</th><th>Contenu</th><th>État</th></tr></thead>
            <tbody>{out.data?.map((o) => <tr key={o.id}><td className="small">{fmtDateTime(o.at)}</td><td><span className="badge brand">{CHANNEL[o.channel] ?? o.channel}</span></td><td className="small">{o.recipient ?? '—'}</td><td className="small">{o.summary}</td><td><span className="badge ok">envoyé (simulé)</span></td></tr>)}</tbody>
          </table>
        </Card>
      )}
      {!can(me, 'ai.use') && <p className="small muted">Votre rôle n'utilise pas directement l'IA.</p>}
    </>
  );
}

/* ---------- Security ---------- */

export function SecurityPage({ me }: { me: Me }) {
  const o = useApi<any>(can(me, 'security.read') ? '/api/security/overview' : null);
  const log = useApi<any[]>('/api/audit?limit=300');
  const [verify, setVerify] = useState<any>(null);
  const [filter, setFilter] = useState('');
  const rows = (log.data ?? []).filter((r) => !filter || JSON.stringify(r).toLowerCase().includes(filter.toLowerCase()));
  return (
    <>
      <div className="topbar"><div><h1>Sécurité et audit</h1><p className="sub">Traçabilité de chaque accès au dossier (qui, quand, quoi, pourquoi), journal chaîné et infalsifiable.</p></div></div>
      {o.data && (
        <div className="grid2">
          <Card title="Mesures en place">
            <ul className="small">{o.data.controls.map((c: string) => <li key={c}>{c}</li>)}</ul>
            <dl className="kv2 small">
              <dt>Clé de chiffrement active</dt><dd className="mono">{o.data.keyring.active} ({o.data.keyring.count} version(s))</dd>
              <dt>Enregistrements chiffrés</dt><dd>{Object.entries(o.data.encryptedRecords).map(([k, v]) => `${k} : ${v}`).join(' · ')}</dd>
              <dt>Sessions actives</dt><dd>{o.data.activeSessions}</dd>
              <dt>Refus d'accès (24 h)</dt><dd>{o.data.refusals24h}</dd>
            </dl>
          </Card>
          <Card title="Bris de glace récents">
            {o.data.breakGlass.length ? o.data.breakGlass.map((g: any, i: number) => <div key={i} className="small" style={{ marginBottom: 6 }}><b>{g.username}</b> · {fmtDateTime(g.granted_at)}<div className="muted">{g.reason}</div></div>) : <Empty>Aucun.</Empty>}
          </Card>
        </div>
      )}
      <Card title="Journal d'audit" actions={<>
        <input style={{ width: 220 }} placeholder="Filtrer…" value={filter} onChange={(e) => setFilter(e.target.value)} />
        <button className="btn small" onClick={async () => setVerify(await api('/api/audit/verify'))}>Vérifier l'intégrité de la chaîne</button>
      </>}>
        {verify && (verify.ok ? <div className="alert ok">Chaîne intègre : {verify.checked} entrées vérifiées, aucune modification ni suppression détectée.</div> : <div className="alert danger">Chaîne rompue à l'entrée n° {verify.brokenAt} : modification ou suppression détectée.</div>)}
        <table className="t">
          <thead><tr><th>#</th><th>Date</th><th>Acteur</th><th>Action</th><th>Patient</th><th>Résultat</th><th>Détail</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.seq}><td className="mono">{r.seq}</td><td className="small">{fmtDateTime(r.at)}</td><td>{r.actor} <span className="small muted">{r.role}</span></td><td>{r.action}</td>
              <td className="mono small">{r.patient_id ? r.patient_id.slice(0, 8) : ''}</td><td><span className={`badge ${r.outcome === 'ok' ? 'ok' : 'danger'}`}>{r.outcome}</span></td><td className="small muted">{r.detail}</td></tr>
          ))}</tbody>
        </table>
      </Card>
    </>
  );
}
