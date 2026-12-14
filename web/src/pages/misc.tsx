import { useState } from 'react';
import { api, Card, Empty, ENC_STATUS, fmtDate, fmtDateTime, fmtTime, go, Icon, IdStatus, ListItem, PageHeader, RTable, since, Spinner, toast, Tri, useApi, useBusy } from '../ui.tsx';
import type { IconName } from '../icons.tsx';
import { can, type Me } from '../App.tsx';
import { BoardExtras } from './phase1.tsx';
import { TensionCard } from './phase2.tsx';

/* ---------- Worklist ---------- */

const TASK_ICON: Record<string, IconName> = {
  tri: 'siren', prise_en_charge: 'siren', droits: 'euro', doublon: 'merge', validation_lettre: 'file', lettre_manquante: 'alert', transport: 'send',
  bionettoyage: 'broom', conflit_lit: 'alert', medecin_traitant: 'user', demande_lit: 'bed',
  ed_premier_contact: 'timer', ed_reevaluation: 'refresh', avis_demande: 'message', avis_relance: 'message', avis_recu: 'message',
  sortie_retard: 'door', psy_echeance: 'scale', psy_contention: 'lock', psy_jld_info: 'scale',
  orientation_social: 'route', orientation_accord: 'route', orientation_relance: 'route', transport_commande: 'truck',
  imagerie_validation: 'scan', imagerie_refus: 'scan', imagerie_cr: 'scan', transfusion_controle: 'droplet', conciliation_ecart: 'pill',
  rcp_decision: 'ribbon', rcp_pps: 'ribbon', naissance_declaration: 'baby', naissance_depistage: 'baby', eigs_validation: 'alert', eigs_partie2: 'alert',
  bloc_materiel: 'scissors', bloc_anesthesie: 'scissors', bloc_appel: 'phone', bloc_reprogrammer: 'calendar', codage_bloque: 'list',
};

function openTask(x: any) {
  if (x.kind === 'doublon') return go('/identitovigilance');
  if (x.kind.startsWith('orientation_') && x.encounter_id) return go(`/sejours/${x.encounter_id}?tab=parcours`);
  if (x.kind === 'transport_commande') return go('/transports');
  if (x.kind.startsWith('bloc_')) return go('/bloc');
  if (x.kind === 'imagerie_validation') return go('/imagerie');
  if (['imagerie_refus', 'imagerie_cr', 'transfusion_controle'].includes(x.kind) && x.encounter_id) return go(`/sejours/${x.encounter_id}?tab=examens`);
  if (x.kind === 'conciliation_ecart' && x.encounter_id) return go(`/sejours/${x.encounter_id}?tab=medicaments`);
  if (x.kind === 'rcp_decision') return go('/rcp');
  if (x.kind === 'rcp_pps' && x.ref) return go(`/documents/${x.ref}`);
  if (x.kind.startsWith('naissance_')) return go('/maternite');
  if (x.kind.startsWith('eigs_')) return go('/qualite');
  if (['validation_lettre', 'transport'].includes(x.kind) && x.ref) return go(`/documents/${x.ref}`);
  if (['bionettoyage', 'conflit_lit', 'demande_lit'].includes(x.kind)) return go('/lits');
  if (['avis_demande', 'avis_relance'].includes(x.kind)) return go('/avis');
  if (x.kind === 'psy_echeance' && x.ref) return go(`/psychiatrie/${String(x.ref).split(':')[0]}`);
  if (['psy_contention', 'psy_jld_info'].includes(x.kind)) return go('/psychiatrie');
  if (x.encounter_id) return go(`/sejours/${x.encounter_id}`);
  if (x.patient_id) return go(`/patients/${x.patient_id}`);
}

export function TasksList({ limit }: { me: Me; limit?: number }) {
  const t = useApi<any[]>('/api/tasks');
  const { busy, run } = useBusy();
  if (!t.data) return <div className="row" style={{ padding: 8 }}><Spinner /></div>;
  if (!t.data.length) return <Empty icon="check">Rien à faire pour l'instant. Les agents vous créeront une tâche si une action humaine est nécessaire.</Empty>;
  const rows = limit ? t.data.slice(0, limit) : t.data;
  return (
    <div>
      {rows.map((x) => (
        <div key={x.id} className="task">
          <span className={`prio prio-${x.priority}`} />
          <span className="li-ic" style={{ width: 36, height: 36 }}><Icon name={TASK_ICON[x.kind] ?? 'tasks'} size={17} /></span>
          <div className="body" role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={() => openTask(x)} onKeyDown={(e) => e.key === 'Enter' && openTask(x)}>
            <div className="t">{x.title}</div>
            {x.detail && <div className="detail">{x.detail}</div>}
            <div className="xs muted" style={{ marginTop: 4 }}>{x.priority} · il y a {since(x.created_at)} · {x.created_by === 'workflow' || x.created_by.startsWith('dispositif') ? 'créée par un agent' : `par ${x.created_by}`}</div>
          </div>
          <button className="btn soft small" disabled={busy} onClick={() => run(async () => { await api(`/api/tasks/${x.id}/done`, 'POST', {}); void t.reload(); })} aria-label="Marquer comme fait"><Icon name="check" size={16} /><span className="only-desktop">Fait</span></button>
        </div>
      ))}
      {limit && t.data.length > limit && <a className="btn ghost small block" style={{ marginTop: 8 }} href="#/taches">{t.data.length - limit} autre(s) tâche(s)</a>}
    </div>
  );
}

export function TasksPage({ me }: { me: Me }) {
  return (
    <>
      <PageHeader title="Mes tâches" sub={`${me.roleLabel} — créées par les agents ou par vos collègues, classées par priorité.`} />
      <Card><TasksList me={me} /></Card>
    </>
  );
}

/* ---------- Unit boards (ED and wards) ---------- */

export function BoardPage({ me, unit, chooser }: { me: Me; unit: string; chooser?: boolean }) {
  const units = useApi<any[]>('/api/units');
  const list = useApi<any[]>(`/api/encounters?unit=${unit}`, [unit]);
  const [q, setQ] = useState('');
  const rows = (list.data ?? []).filter((e) => !q || `${e.patient.name} ${e.data.reason} ${e.bedLabel ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const name = units.data?.find((u) => u.code === unit)?.name ?? unit;
  const order = ['1', '2', '3A', '3B', '4', '5'];
  const sorted = unit === 'URG'
    ? [...rows].sort((a, b) => Number(b.status === 'attente') - Number(a.status === 'attente') || order.indexOf(a.triageLevel ?? '9') - order.indexOf(b.triageLevel ?? '9'))
    : rows;
  const waiting = (list.data ?? []).filter((r) => r.status === 'attente').length;
  return (
    <>
      <PageHeader
        title={unit === 'URG' ? 'Urgences' : name}
        sub={`${list.data?.length ?? '…'} patient(s) présent(s)${unit === 'URG' ? ` · ${waiting} en attente de tri` : ''}`}
        actions={<>{can(me, 'encounter.create') && <a className="btn primary" href="#/patients/nouveau"><Icon name="userPlus" size={18} />Admission</a>}</>}
      />
      {chooser && units.data && (
        <div className="tabs">{units.data.map((u) => <button key={u.code} className={u.code === unit ? 'on' : ''} onClick={() => go(`/service/${u.code}`)}>{u.name}</button>)}</div>
      )}
      {unit === 'URG' && <TensionCard me={me} />}
      <div className="searchbar" style={{ marginBottom: 14 }}><Icon name="search" size={18} /><input placeholder="Filtrer : nom, motif, box…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {!list.data ? <Spinner /> : sorted.length ? (
        <div className="board">
          {sorted.map((e) => (
            <a key={e.id} className="pcard" href={`#/sejours/${e.id}`}>
              {unit === 'URG' ? <Tri level={e.triageLevel} lg /> : <span className="li-ic" style={{ width: 46, height: 46, borderRadius: 14 }}><Icon name="bed" /></span>}
              <div className="body">
                <div className="row" style={{ gap: 6 }}><span className="name">{e.patient.name}</span><span className="xs muted">{e.patient.age} ans · {e.patient.sex}</span></div>
                <div className="motif">{e.data.reason}</div>
                <div className="row" style={{ gap: 6 }}>
                  <span className={`badge ${e.status === 'attente' ? 'danger' : e.status === 'sortie_prevue' ? 'warn' : ''}`}>{ENC_STATUS[e.status]}</span>
                  <span className={`badge ${e.bedLabel ? 'brand' : 'warn'}`}><Icon name="bed" size={13} />{e.bedLabel ?? 'sans lit'}</span>
                  {e.patient.status !== 'qualifiee' && <span className="badge danger">INS non qualifiée</span>}
                  <BoardExtras e={e} />
                </div>
              </div>
              <div style={{ textAlign: 'right' }}><div className="small"><b>{since(e.arrivalAt)}</b></div><div className="xs muted">arrivé {fmtTime(e.arrivalAt)}</div></div>
            </a>
          ))}
        </div>
      ) : <Card><Empty icon="users">Aucun patient.</Empty></Card>}
    </>
  );
}

/* ---------- Identity vigilance ---------- */

export function IdentityVigilancePage({ me }: { me: Me }) {
  const tasks = useApi<any[]>('/api/tasks');
  const dups = (tasks.data ?? []).filter((t) => t.kind === 'doublon');
  return (
    <>
      <PageHeader title="Identitovigilance" sub="Doublons suspectés par l'agent (index aveugles et similarité), à confirmer par la cellule. Indicateur : doublons traités sous 72 h." />
      {!tasks.data ? <Spinner /> : dups.length ? dups.map((t) => <DuplicatePair key={t.id} me={me} task={t} onDone={() => void tasks.reload()} />) : <Card><Empty icon="shield">Aucun doublon suspecté.</Empty></Card>}
    </>
  );
}

function DuplicatePair({ task, onDone }: { me: Me; task: any; onDone: () => void }) {
  const [a, b] = (task.ref as string).split(':');
  const pa = useApi<any>(`/api/patients/${a}`);
  const pb = useApi<any>(`/api/patients/${b}`);
  const { busy, run } = useBusy();
  if (pa.error || pb.error) return <Card><div className="alert info"><Icon name="check" />Paire déjà traitée.<span className="spacer" /><button className="btn small ghost" onClick={() => run(async () => { await api(`/api/tasks/${task.id}/done`, 'POST', {}); onDone(); })}>Clore</button></div></Card>;
  if (!pa.data || !pb.data) return <Card><Spinner /></Card>;
  const rank: Record<string, number> = { qualifiee: 3, validee: 2, recuperee: 1, provisoire: 0 };
  const [keep, dup] = rank[pa.data.status] >= rank[pb.data.status] ? [pa.data, pb.data] : [pb.data, pa.data];
  const merge = () => run(async () => { await api('/api/patients/merge', 'POST', { keepId: keep.id, dupId: dup.id }); toast('Identités fusionnées : séjours, documents et données rattachés au dossier de référence'); onDone(); });
  const rows: [string, (x: any) => string | undefined][] = [
    ['IPP', (x) => x.ipp], ['Nom de naissance', (x) => x.identity.birthName], ['Prénom(s)', (x) => x.identity.givenNames], ['Naissance', (x) => fmtDate(x.identity.birthDate)],
    ['Sexe', (x) => x.identity.sex], ['INS', (x) => x.identity.ins?.matricule], ['Téléphone', (x) => x.identity.phone], ['Séjours', (x) => String(x.encounters.length)], ['Créé le', (x) => fmtDateTime(x.createdAt)],
  ];
  return (
    <Card title={task.title} icon="merge">
      <p className="small muted">{task.detail}</p>
      <div style={{ overflowX: 'auto' }}>
        <table className="cmp">
          <thead><tr><th /><th>Référence<br /><IdStatus s={keep.status} /></th><th>Doublon<br /><IdStatus s={dup.status} /></th></tr></thead>
          <tbody>{rows.map(([l, f]) => { const va = f(keep) ?? '—', vb = f(dup) ?? '—'; return <tr key={l}><td className="muted small">{l}</td><td>{va}</td><td style={{ background: va !== vb ? 'var(--warn-soft)' : undefined }}>{vb}</td></tr>; })}</tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn primary" disabled={busy} onClick={merge}><Icon name="merge" size={18} />Fusionner</button>
        <button className="btn ghost" disabled={busy} onClick={() => run(async () => { await api(`/api/tasks/${task.id}/done`, 'POST', {}); toast('Marqué : deux personnes distinctes'); onDone(); })}>Personnes différentes</button>
      </div>
    </Card>
  );
}

/* ---------- Automation, interoperability and AI ---------- */

const CHANNEL: Record<string, [string, IconName]> = {
  hl7: ['HL7 v2 · applications existantes', 'refresh'], mssante: ['MSSanté', 'send'], dmp: ['DMP / Mon espace santé', 'file'], ror: ['ROR', 'bed'],
  insi: ['Téléservice INSi', 'shield'], sesam_vitale: ['SESAM-Vitale', 'card'], cdri: ['CDRi', 'euro'],
};

export function AutomationPage({ me }: { me: Me }) {
  const wf = useApi<any[]>('/api/workflows');
  const out = useApi<any[]>('/api/outbox');
  const ai = useApi<any>('/api/ai/status');
  const [tab, setTab] = useState('agents');
  return (
    <>
      <PageHeader title="Agents et IA" sub="Chaque action d'un agent est tracée et expliquée. Les agents préparent, contrôlent et transmettent ; les décisions restent humaines." />
      <Card title="IA souveraine (Mistral)" icon="sparkles" actions={<button className="btn ghost small" onClick={async () => { ai.setData(await api('/api/ai/status?force=1')); }}><Icon name="refresh" size={16} />Tester</button>}>
        {ai.data && (ai.data.ok
          ? <div className="alert ok"><Icon name="check" /><div>Modèle joignable sur <span className="mono">{ai.data.endpoint}</span> — <b>{ai.data.model}</b>. Les données ne quittent pas l'établissement.</div></div>
          : <div className="alert warn"><Icon name="alert" /><div>Aucun modèle Mistral joignable ({ai.data.error}). <b>Mode dégradé</b> : synthèses extractives clairement signalées, extraction par règles. Le README explique comment brancher Ministral ou Mistral Small en local.</div></div>)}
        <div className="list">
          <ListItem icon="eye" title="Pseudonymisation avant tout prompt" sub="Même vers le modèle hébergé localement." />
          <ListItem icon="check" title="Contrôle automatique des sorties" sub="Sources citées, valeurs et médicaments retrouvés dans le dossier, allergies jamais contredites." />
          <ListItem icon="file" title="Identité, allergies, traitements jamais générés" sub="Ils proviennent des données structurées." />
          <ListItem icon="shield" title="Usage administratif et rédactionnel" sub="Aucune aide à la décision clinique : hors dispositif médical, pas de système à haut risque (AI Act)." />
        </div>
      </Card>
      <div className="tabs">
        <button className={tab === 'agents' ? 'on' : ''} onClick={() => setTab('agents')}><Icon name="zap" size={16} />Activité des agents</button>
        <button className={tab === 'flux' ? 'on' : ''} onClick={() => setTab('flux')}><Icon name="send" size={16} />Échanges</button>
      </div>
      {tab === 'agents' && (
        <Card>
          {!wf.data ? <Spinner /> : wf.data.map((r) => (
            <div key={r.id} className="task">
              <span className="li-ic" style={{ width: 36, height: 36, background: 'var(--accent-soft)', color: 'var(--accent)' }}><Icon name="zap" size={17} /></span>
              <div className="body">
                <div className="row" style={{ gap: 6 }}><span className="t">{r.workflow}</span><span className={`badge ${r.status === 'ok' ? 'ok' : 'danger'}`}>{r.status}</span></div>
                <div className="xs muted">{r.trigger_event} · {fmtDateTime(r.at)} · {r.duration_ms} ms</div>
                <ul className="small" style={{ margin: '6px 0 0 16px', padding: 0 }}>{r.steps.map((s: any, i: number) => <li key={i}>{s.step} : <span className="muted">{s.result}</span></li>)}</ul>
              </div>
            </div>
          ))}
        </Card>
      )}
      {tab === 'flux' && (
        <Card flush>
          <p className="small muted" style={{ padding: '14px 16px 0' }}>Services nationaux simulés : chaque connecteur respecte le contrat du service réel pour être remplacé par la version homologuée.</p>
          <div className="list">
            {out.data?.map((o) => {
              const [label, ic] = CHANNEL[o.channel] ?? [o.channel, 'send' as IconName];
              return <ListItem key={o.id} icon={ic} title={o.summary} sub={`${label}${o.recipient ? ` → ${o.recipient}` : ''}`} meta={<><span className="badge ok">simulé</span><span className="xs muted">{fmtTime(o.at)}</span></>} />;
            })}
          </div>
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
      <PageHeader title="Sécurité et audit" sub="Chaque accès au dossier est tracé (qui, quand, quoi, pourquoi) dans un journal chaîné et infalsifiable."
        actions={<button className="btn primary" onClick={async () => setVerify(await api('/api/audit/verify'))}><Icon name="shield" size={18} />Vérifier la chaîne</button>} />
      {verify && (verify.ok
        ? <div className="alert ok"><Icon name="check" /><div>Chaîne intègre : <b>{verify.checked}</b> entrées vérifiées, aucune modification ni suppression détectée.</div></div>
        : <div className="alert danger"><Icon name="alert" /><div>Chaîne rompue à l'entrée n° {verify.brokenAt} : modification ou suppression détectée.</div></div>)}
      {o.data && (
        <>
          <div className="stats">
            <div className="stat"><span className="ic"><Icon name="key" size={18} /></span><div className="v mono" style={{ fontSize: 16 }}>{o.data.keyring.active}</div><div className="l">clé de chiffrement active</div></div>
            <div className="stat ok"><span className="ic"><Icon name="lock" size={18} /></span><div className="v">{Object.values(o.data.encryptedRecords as Record<string, number>).reduce((a, b) => a + b, 0)}</div><div className="l">enregistrements chiffrés</div></div>
            <div className="stat"><span className="ic"><Icon name="users" size={18} /></span><div className="v">{o.data.activeSessions}</div><div className="l">sessions actives</div></div>
            <div className="stat danger"><span className="ic"><Icon name="alert" size={18} /></span><div className="v">{o.data.refusals24h}</div><div className="l">refus d'accès (24 h)</div></div>
          </div>
          <div className="grid2">
            <Card title="Mesures en place" icon="shield"><div className="list">{o.data.controls.map((c: string) => <ListItem key={c} icon="check" title={<span className="small" style={{ fontWeight: 500 }}>{c}</span>} />)}</div></Card>
            <Card title="Bris de glace récents" icon="alert">
              {o.data.breakGlass.length ? <div className="list">{o.data.breakGlass.map((g: any, i: number) => <ListItem key={i} avatar={g.username} title={g.username} sub={g.reason} meta={<span className="xs muted">{fmtDateTime(g.granted_at)}</span>} />)}</div> : <Empty icon="check">Aucun.</Empty>}
            </Card>
          </div>
        </>
      )}
      <Card title="Journal d'audit" icon="list" flush>
        <div style={{ padding: '0 16px 12px' }}><div className="searchbar"><Icon name="search" size={18} /><input placeholder="Filtrer (acteur, action, patient…)" value={filter} onChange={(e) => setFilter(e.target.value)} /></div></div>
        <RTable
          rows={rows} rowKey={(r) => String(r.seq)}
          cols={[
            { label: 'Action', primary: true, render: (r) => <div className="row" style={{ gap: 8 }}><b>{r.action}</b><span className={`badge ${r.outcome === 'ok' ? 'ok' : 'danger'}`}>{r.outcome}</span></div> },
            { label: 'Acteur', render: (r) => <span>{r.actor} <span className="xs muted">{r.role}</span></span> },
            { label: 'Date', render: (r) => <span className="small">{fmtDateTime(r.at)}</span> },
            { label: 'Patient', render: (r) => r.patient_id ? <span className="mono">{r.patient_id.slice(0, 8)}</span> : '' },
            { label: 'Détail', render: (r) => <span className="small muted">{r.detail}</span> },
            { label: 'N°', hideMobile: true, render: (r) => <span className="mono">{r.seq}</span> },
          ]}
        />
      </Card>
    </>
  );
}
