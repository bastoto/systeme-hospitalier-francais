import { useState } from 'react';
import { api, age, Avatar, BED_COLOR, BED_LABEL, Card, DOC_STATUS, Empty, ENC_STATUS, Field, fmtDateTime, go, Icon, IdStatus, ListItem, Modal, Runs, since, Spinner, toast, Tri, useApi, useBusy } from '../ui.tsx';
import type { IconName } from '../icons.tsx';
import { can, type Me } from '../App.tsx';
import { BedPicker, bedPlace } from './beds.tsx';
import { BedRequestCard, EdCard, ForecastCard, OpinionsTab } from './phase1.tsx';
import { EdPackCard, ParcoursTab, RpuTab, TransportCard } from './phase2.tsx';
import { DictationPanel, EigsCard, ExamensTab, MedsTab } from './phase3.tsx';

const KIND: Record<string, [string, IconName]> = {
  note: ['Notes et observations', 'file'], allergie: ['Allergies', 'alert'], traitement: ['Traitements', 'activity'], diagnostic: ['Diagnostics', 'stethoscope'], resultat: ['Résultats', 'list'], constantes: ['Constantes', 'activity'],
};
const DEST: Record<string, string> = { domicile: 'Retour à domicile', transfert_mco: 'Transfert en court séjour', smr: 'SMR (soins de suite et réadaptation)', ehpad: 'Retour en EHPAD', had: 'HAD', autre: 'Autre' };

export function EncounterPage({ me, id }: { me: Me; id: string }) {
  const r = useApi<any>(`/api/encounters/${id}`);
  const [tab, setTab] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('tab') ?? 'resume');
  const [runs, setRuns] = useState<any[] | null>(null);
  if (r.error) return <div className="alert danger"><Icon name="alert" />{r.error}</div>;
  if (!r.data) return <Spinner />;
  const { encounter: e, patient: p, clinicalAccess } = r.data;
  const done = (x?: any[]) => { if (x) setRuns(x); void r.reload(); };
  const tabs: [string, string, IconName, boolean][] = [
    ['resume', 'Résumé', 'list', true],
    ['tri', 'Tri IOA', 'siren', can(me, 'encounter.triage') && e.kind === 'urgence'],
    ['clinique', 'Dossier clinique', 'stethoscope', can(me, 'clinical.read')],
    ['avis', 'Avis', 'message', can(me, 'clinical.read') && clinicalAccess],
    ['examens', 'Examens', 'scan', can(me, 'clinical.read') && clinicalAccess],
    ['medicaments', 'Médicaments', 'pill', can(me, 'clinical.read') && clinicalAccess && e.kind !== 'urgence'],
    ['parcours', 'Parcours de sortie', 'route', e.kind !== 'urgence' && (can(me, 'orientation.checklist') || can(me, 'orientation.social') || can(me, 'orientation.medical'))],
    ['rpu', 'RPU', 'list', e.kind === 'urgence' && (can(me, 'rpu.write') || can(me, 'rpu.validate'))],
    ['sortie', 'Sortie', 'door', can(me, 'encounter.discharge')],
    ['documents', 'Documents', 'file', true],
  ];
  return (
    <>
      <section className="card">
        <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
          {e.kind === 'urgence' ? <Tri level={e.triageLevel} lg /> : <Avatar name={p.name} size="lg" />}
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1><a href={`#/patients/${p.id}`} style={{ color: 'inherit' }}>{p.name}</a></h1>
            <div className="small muted" style={{ marginTop: 4 }}>{age(p.birthDate)} ans · {p.sex} · {e.kind === 'urgence' ? 'Urgences' : 'Hospitalisation'} · {e.unit} · arrivé(e) il y a {since(e.arrivalAt)}</div>
            <div className="row" style={{ marginTop: 8, gap: 6 }}>
              <span className={`badge ${e.status === 'attente' ? 'danger' : e.status === 'sortie_prevue' ? 'warn' : 'brand'}`}>{ENC_STATUS[e.status]}</span>
              <IdStatus s={p.status} />
              {r.data.bed && <span className="badge" style={{ background: BED_COLOR[r.data.bed.status], color: '#fff' }}><Icon name="bed" size={13} />{r.data.bed.label}</span>}
            </div>
          </div>
        </div>
      </section>
      <div className="tabs">{tabs.filter((t) => t[3]).map(([k, l, ic]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><Icon name={ic} size={16} />{l}</button>)}</div>
      <Runs runs={runs} />
      {tab === 'resume' && <Summary me={me} data={r.data} onDone={done} />}
      {tab === 'tri' && <Triage e={e} onDone={(x) => { done(x); setTab('resume'); }} />}
      {tab === 'clinique' && (clinicalAccess ? <Clinical me={me} data={r.data} onDone={() => void r.reload()} /> : <BreakGlass patientId={p.id} onDone={() => void r.reload()} />)}
      {tab === 'sortie' && (clinicalAccess ? <><EdPackCard data={r.data} key={runs?.length ?? 0} /><Discharge e={e} onDone={done} /><TransportCard me={me} data={r.data} /></> : <BreakGlass patientId={p.id} onDone={() => void r.reload()} />)}
      {tab === 'avis' && <OpinionsTab me={me} data={r.data} />}
      {tab === 'parcours' && <ParcoursTab me={me} data={r.data} />}
      {tab === 'rpu' && <RpuTab me={me} data={r.data} />}
      {tab === 'examens' && <ExamensTab me={me} data={r.data} />}
      {tab === 'medicaments' && <MedsTab me={me} data={r.data} />}
      {tab === 'documents' && <Documents me={me} data={r.data} onDone={() => void r.reload()} />}
    </>
  );
}

function Summary({ me, data, onDone }: { me: Me; data: any; onDone: (runs?: any[]) => void }) {
  const { encounter: e, identity: i } = data;
  const [picking, setPicking] = useState(false);
  const { busy, run } = useBusy();
  const unitOf = (code: string) => data.bedUnits?.find((u: any) => u.code === code);
  const canChoose = (can(me, 'bed.update') || can(me, 'bed.request')) && e.status !== 'sorti';
  const discharge = () => run(async () => { const r = await api<any>(`/api/encounters/${e.id}/discharge`, 'POST', {}); toast('Sortie enregistrée'); onDone(r.runs); });
  return (
    <div className="grid2">
      <div>
        <EdCard me={me} data={data} onDone={onDone} />
        <ForecastCard me={me} data={data} onDone={onDone} key={data.forecast?.forecastDate ?? 'none'} />
        <Card title="Séjour" icon="stethoscope">
          <dl className="kv">
            <dt>Motif</dt><dd>{e.data.reason}</dd>
            {e.data.arrivalMode && <><dt>Mode d'arrivée</dt><dd>{e.data.arrivalMode}</dd></>}
            <dt>Arrivée</dt><dd>{fmtDateTime(e.arrivalAt)}</dd>
            {e.data.triage && <><dt>Tri IOA</dt><dd><Tri level={e.data.triage.level} /> par {e.data.triage.by}, {fmtDateTime(e.data.triage.at)}<div className="small muted">{Object.entries(e.data.triage.vitals ?? {}).map(([k, v]) => `${k} ${v}`).join(' · ')}{e.data.triage.pain ? ` · EVA ${e.data.triage.pain}` : ''}</div></dd></>}
            {e.data.dischargePlan && <><dt>Sortie prévue</dt><dd>{fmtDateTime(e.data.dischargePlan.plannedAt)} — {DEST[e.data.dischargePlan.destination]}</dd></>}
            {e.dischargedAt && <><dt>Sortie</dt><dd>{fmtDateTime(e.dischargedAt)}</dd></>}
            <dt>Médecin traitant</dt><dd>{i.gp?.name ?? <span className="badge warn">inconnu</span>}</dd>
          </dl>
          {e.status !== 'sorti' && (can(me, 'encounter.discharge') || can(me, 'bed.manage')) && (
            <button className="btn danger block" style={{ marginTop: 14 }} disabled={busy} onClick={discharge}><Icon name="door" size={18} />Enregistrer la sortie effective</button>
          )}
        </Card>
      </div>
      <div>
        {(canChoose || data.bed) && (
          <Card title="Lit" icon="bed">
            {data.bed
              ? <ListItem icon="pin" title={bedPlace(data.bed, unitOf(data.bed.unit))} sub={BED_LABEL[data.bed.status]} />
              : <p className="small muted">Aucun lit affecté.</p>}
            {data.pendingBed && (
              <div className="alert info"><Icon name="send" size={18} /><div><b>Demande en attente</b> : {bedPlace(data.pendingBed, unitOf(data.pendingBed.unit))}. Le lit est réservé ; le gestionnaire de lits ou l'unité doit valider.</div></div>
            )}
            {canChoose && <button className="btn primary block" style={{ marginTop: 10 }} onClick={() => setPicking(true)}><Icon name="map" size={18} />{data.bed ? 'Changer de lit sur le plan' : 'Choisir un lit sur le plan'}</button>}
          </Card>
        )}
        <BedRequestCard me={me} data={data} onDone={onDone} />
        <EigsCard me={me} data={data} />
        {picking && <BedPicker me={me} encounter={{ id: e.id, unit: e.unit, bedId: e.bedId }} patientName={data.patient.name} onClose={() => setPicking(false)} onDone={() => { setPicking(false); onDone(); }} />}
        <Card title="Mouvements" icon="activity" flush>
          <div className="list">{data.movements.map((m: any) => <ListItem key={m.id} icon={m.kind === 'sortie' ? 'door' : m.kind === 'admission' ? 'userPlus' : 'bed'} title={m.kind.replace('_', ' ')} sub={[m.from_unit, m.to_unit].filter(Boolean).join(' → ') + (m.bed_id ? ` · ${m.bed_id}` : '')} meta={<span className="xs muted">{fmtDateTime(m.at)}</span>} />)}</div>
        </Card>
      </div>
    </div>
  );
}

function Triage({ e, onDone }: { e: any; onDone: (runs?: any[]) => void }) {
  const t = e.data.triage;
  const [f, setF] = useState({ level: t?.level ?? '', TA: t?.vitals?.TA ?? '', FC: t?.vitals?.FC ?? '', SpO2: t?.vitals?.SpO2 ?? '', T: t?.vitals?.['T°'] ?? '', FR: t?.vitals?.FR ?? '', pain: t?.pain ?? '', note: t?.note ?? '' });
  const { busy, run } = useBusy();
  const save = () => run(async () => {
    const vitals = Object.fromEntries(Object.entries({ TA: f.TA, FC: f.FC, SpO2: f.SpO2, 'T°': f.T, FR: f.FR }).filter(([, v]) => v));
    const r = await api<any>(`/api/encounters/${e.id}/triage`, 'POST', { level: f.level, vitals, pain: f.pain, note: f.note });
    toast('Tri enregistré');
    onDone(r.runs);
  });
  return (
    <Card title="Tri infirmier (échelle FRENCH)" icon="siren">
      <p className="small muted">Le tri reste une décision infirmière : la plateforme ne propose pas de niveau. L'identité est déjà connue, rien n'est ressaisi.</p>
      <div className="row" style={{ gap: 8, marginBottom: 14 }}>
        {['1', '2', '3A', '3B', '4', '5'].map((l) => (
          <button key={l} className={`tri tri-${l} lg`} style={{ border: 0, cursor: 'pointer', outline: f.level === l ? '3px solid var(--ink)' : 'none', outlineOffset: 2, opacity: f.level && f.level !== l ? .45 : 1 }} onClick={() => setF({ ...f, level: l })} aria-pressed={f.level === l}>{l}</button>
        ))}
      </div>
      <div className="form">
        <Field label="Tension artérielle"><input inputMode="numeric" value={f.TA} onChange={(x) => setF({ ...f, TA: x.target.value })} placeholder="120/80" /></Field>
        <Field label="Fréquence cardiaque"><input inputMode="numeric" value={f.FC} onChange={(x) => setF({ ...f, FC: x.target.value })} /></Field>
        <Field label="SpO2"><input inputMode="numeric" value={f.SpO2} onChange={(x) => setF({ ...f, SpO2: x.target.value })} /></Field>
        <Field label="Température"><input inputMode="decimal" value={f.T} onChange={(x) => setF({ ...f, T: x.target.value })} /></Field>
        <Field label="Fréquence respiratoire"><input inputMode="numeric" value={f.FR} onChange={(x) => setF({ ...f, FR: x.target.value })} /></Field>
        <Field label="Douleur (EVA)"><input value={f.pain} onChange={(x) => setF({ ...f, pain: x.target.value })} placeholder="6/10" /></Field>
        <Field label="Observation IOA" wide><textarea rows={3} value={f.note} onChange={(x) => setF({ ...f, note: x.target.value })} /></Field>
      </div>
      <button className="btn primary block" style={{ marginTop: 14 }} disabled={!f.level || busy} onClick={save}>Enregistrer le tri</button>
    </Card>
  );
}

function BreakGlass({ patientId, onDone }: { patientId: string; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const { busy, run } = useBusy();
  const go2 = () => run(async () => { await api(`/api/patients/${patientId}/break-glass`, 'POST', { reason }); toast('Accès accordé pour 1 heure — tracé et signalé'); onDone(); });
  return (
    <Card title="Accès restreint" icon="lock">
      <div className="alert warn"><Icon name="lock" /><div>Ce patient n'est pas pris en charge par votre équipe. Le dossier clinique est réservé à l'équipe de soins (secret médical, art. L1110-4 CSP).</div></div>
      <p className="small">En cas d'urgence, déclenchez un <b>bris de glace</b> : accès d'une heure, motivé, enregistré dans le journal d'audit et visible du RSSI / DPO.</p>
      <textarea rows={2} placeholder="Motif (ex. : avis spécialisé demandé en urgence par le médecin des urgences)" value={reason} onChange={(e) => setReason(e.target.value)} />
      <button className="btn danger block" style={{ marginTop: 10 }} disabled={busy || reason.trim().length < 10} onClick={go2}><Icon name="key" size={18} />Bris de glace</button>
    </Card>
  );
}

function Clinical({ me, data, onDone }: { me: Me; data: any; onDone: () => void }) {
  const { encounter: e, patient: p, clinical } = data;
  const [adding, setAdding] = useState<string | null>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const { busy, run } = useBusy();
  const fields: Record<string, [string, string][]> = {
    note: [['title', 'Titre'], ['text', 'Texte']],
    allergie: [['substance', 'Substance'], ['reaction', 'Réaction']],
    traitement: [['name', 'Médicament'], ['dose', 'Posologie'], ['duration', 'Durée'], ['context', 'Contexte'], ['change', 'Modification du traitement habituel']],
    diagnostic: [['label', 'Diagnostic']],
    resultat: [['label', 'Examen'], ['value', 'Valeur'], ['comment', 'Commentaire']],
  };
  const add = () => run(async () => {
    await api(`/api/patients/${p.id}/clinical`, 'POST', { encounterId: e.id, kind: adding, data: f });
    setF({}); setAdding(null);
    toast('Ajouté au dossier');
    onDone();
  });
  const remove = (id: string) => run(async () => { await api(`/api/clinical/${id}`, 'DELETE'); onDone(); });
  const groups = ['allergie', 'diagnostic', 'traitement', 'resultat', 'constantes', 'note'];
  return (
    <>
      <DictationPanel me={me} data={data} onDone={onDone} />
      {can(me, 'clinical.write') && (
        <div className="tabs">{Object.keys(fields).map((k) => <button key={k} onClick={() => { setAdding(k); setF({}); }}><Icon name="plus" size={15} />{KIND[k][0].split(' ')[0]}</button>)}</div>
      )}
      <div className="grid2">
        {groups.map((g) => {
          const list = clinical.filter((c: any) => c.kind === g);
          if (!list.length) return null;
          return (
            <Card key={g} title={KIND[g][0]} icon={KIND[g][1]}>
              {list.map((c: any) => (
                <div key={c.id} className="task">
                  <div className="body">
                    {g === 'note' && <><div className="t">{c.data.title}</div><div className="detail" style={{ color: 'var(--ink-2)' }}>{c.data.text}</div></>}
                    {g === 'allergie' && <><div className="t">{c.data.substance}</div><div className="detail">{c.data.reaction}</div></>}
                    {g === 'traitement' && <><div className="t">{c.data.name}</div><div className="detail">{c.data.dose}{c.data.duration && ` · ${c.data.duration}`} {c.data.context && <span className="badge">{c.data.context}</span>}{c.data.change && <><br />{c.data.change}</>}</div></>}
                    {g === 'diagnostic' && <div className="t">{c.data.label}</div>}
                    {g === 'resultat' && <><div className="t">{c.data.label} : {c.data.value}</div>{c.data.comment && <div className="detail">{c.data.comment}</div>}</>}
                    {g === 'constantes' && <div className="t">{Object.entries(c.data).map(([k, v]) => `${k} ${v}`).join(' · ')}</div>}
                    <div className="xs muted" style={{ marginTop: 4 }}>{c.authorRole} · {fmtDateTime(c.createdAt)}</div>
                  </div>
                  {can(me, 'clinical.write') && <button className="iconbtn" onClick={() => remove(c.id)} aria-label="Retirer"><Icon name="close" size={18} /></button>}
                </div>
              ))}
            </Card>
          );
        })}
      </div>
      {!clinical.length && <Card><Empty icon="file">Dossier clinique vide pour ce séjour.</Empty></Card>}
      {adding && (
        <Modal title={`Ajouter : ${KIND[adding][0].toLowerCase()}`} onClose={() => setAdding(null)}>
          <div className="form">
            {fields[adding].map(([k, l]) => (
              <Field key={k} label={l} wide={k === 'text' || k === 'change'}>
                {k === 'text' ? <textarea rows={7} value={f[k] ?? ''} onChange={(x) => setF({ ...f, [k]: x.target.value })} />
                  : k === 'context' ? <select value={f[k] ?? ''} onChange={(x) => setF({ ...f, [k]: x.target.value })}><option value="">—</option><option value="domicile">Traitement habituel</option><option value="sejour">Pendant le séjour</option><option value="sortie">Traitement de sortie</option></select>
                  : <input value={f[k] ?? ''} onChange={(x) => setF({ ...f, [k]: x.target.value })} />}
              </Field>
            ))}
          </div>
          <button className="btn primary block" style={{ marginTop: 16 }} disabled={busy || !Object.values(f).some((v) => v.trim())} onClick={add}>Ajouter au dossier</button>
        </Modal>
      )}
    </>
  );
}

function Discharge({ e, onDone }: { e: any; onDone: (runs?: any[]) => void }) {
  const plan = e.data.dischargePlan;
  const tomorrow = new Date(Date.now() + 86_400_000); tomorrow.setHours(11, 0, 0, 0);
  const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [f, setF] = useState({
    destination: plan?.destination ?? 'domicile', plannedAt: plan ? local(new Date(plan.plannedAt)) : local(tomorrow), destinationDetail: plan?.destinationDetail ?? '', followUp: plan?.followUp ?? '',
    transport: plan?.transport?.needed ?? false, mode: plan?.transport?.mode ?? 'vsl', reason: plan?.transport?.reason ?? '', seated: plan?.transport?.seated ?? true,
    workStop: plan?.workStop?.needed ?? false, days: String(plan?.workStop?.days ?? 7),
  });
  const { busy, run } = useBusy();
  const save = () => run(async () => {
    const r = await api<any>(`/api/encounters/${e.id}/discharge-plan`, 'POST', {
      destination: f.destination, plannedAt: new Date(f.plannedAt).toISOString(), destinationDetail: f.destinationDetail || undefined, followUp: f.followUp || undefined,
      transport: { needed: f.transport, mode: f.transport ? f.mode : 'aucun', reason: f.reason, seated: f.seated },
      workStop: { needed: f.workStop, days: Number(f.days) },
    });
    toast('Sortie planifiée : le dossier de sortie est prêt');
    onDone(r.runs);
  });
  return (
    <Card title="Préparer la sortie" icon="door">
      <div className="alert info"><Icon name="sparkles" /><div>Une seule saisie : la plateforme prépare le bulletin de situation, la lettre de liaison (synthèse rédigée par Mistral, à valider), le bon de transport, l'arrêt de travail et la demande de SMR, puis prévient le gestionnaire de lits.</div></div>
      <div className="form">
        <Field label="Destination"><select value={f.destination} onChange={(x) => setF({ ...f, destination: x.target.value })}>{Object.entries(DEST).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Date et heure de sortie"><input type="datetime-local" value={f.plannedAt} onChange={(x) => setF({ ...f, plannedAt: x.target.value })} /></Field>
        <Field label="Établissement / précision"><input value={f.destinationDetail} onChange={(x) => setF({ ...f, destinationDetail: x.target.value })} /></Field>
        <Field label="Suivi prévu" wide><input value={f.followUp} onChange={(x) => setF({ ...f, followUp: x.target.value })} placeholder="Consultation de contrôle, examens à prévoir…" /></Field>
        <label className="check wide"><input type="checkbox" checked={f.transport} onChange={(x) => setF({ ...f, transport: x.target.checked })} />Transport sanitaire</label>
        {f.transport && <>
          <Field label="Mode"><select value={f.mode} onChange={(x) => setF({ ...f, mode: x.target.value })}><option value="vsl">VSL</option><option value="taxi_conventionne">Taxi conventionné</option><option value="ambulance">Ambulance</option></select></Field>
          <Field label="Justification"><input value={f.reason} onChange={(x) => setF({ ...f, reason: x.target.value })} /></Field>
          <label className="check"><input type="checkbox" checked={f.seated} onChange={(x) => setF({ ...f, seated: x.target.checked })} />Position assise</label>
        </>}
        <label className="check wide"><input type="checkbox" checked={f.workStop} onChange={(x) => setF({ ...f, workStop: x.target.checked })} />Arrêt de travail</label>
        {f.workStop && <Field label="Nombre de jours"><input type="number" inputMode="numeric" min={1} value={f.days} onChange={(x) => setF({ ...f, days: x.target.value })} /></Field>}
      </div>
      <button className="btn ai block" style={{ marginTop: 16 }} disabled={busy} onClick={save}>{busy ? <><Spinner />Préparation du dossier de sortie…</> : <><Icon name="sparkles" size={18} />Planifier la sortie et préparer les documents</>}</button>
    </Card>
  );
}

function Documents({ me, data, onDone }: { me: Me; data: any; onDone: () => void }) {
  const { busy, run } = useBusy();
  const gen = (template: string) => run(async () => {
    const r = await api<any>('/api/documents', 'POST', { template, patientId: data.patient.id, encounterId: data.encounter.id });
    toast('Document généré depuis le dossier');
    onDone();
    go(`/documents/${r.id}`);
  });
  return (
    <div className="grid2">
      <Card title="Documents du séjour" icon="file" flush>
        {data.documents.length ? <div className="list">{data.documents.map((d: any) => {
          const [l, c] = DOC_STATUS[d.status] ?? [d.status, ''];
          return <ListItem key={d.id} icon="file" href={`#/documents/${d.id}`} title={d.title} sub={fmtDateTime(d.created_at)} meta={<>{d.ai_assisted ? <span className="badge accent">IA</span> : null}<span className={`badge ${c}`}>{l}</span></>} />;
        })}</div> : <Empty icon="file">Aucun document.</Empty>}
      </Card>
      <Card title="Générer — pré-rempli, zéro ressaisie" icon="zap">
        {data.templates.map((t: any) => {
          const allowed = can(me, t.category === 'clinique' ? 'document.clinical' : 'document.admin');
          return (
            <div key={t.id} className="task">
              <div className="body"><div className="t">{t.title}</div><div className="detail">{t.description}</div>{t.validation && <span className="badge warn" style={{ marginTop: 6 }}>validation médicale</span>}</div>
              <button className="btn soft small" disabled={busy || !t.available || !allowed} title={!t.available ? 'Non applicable à ce séjour' : !allowed ? 'Réservé' : ''} onClick={() => gen(t.id)}><Icon name="plus" size={16} />Générer</button>
            </div>
          );
        })}
      </Card>
    </div>
  );
}

/* ---------- Document view and validation ---------- */

export function DocumentPage({ me, id }: { me: Me; id: string }) {
  const d = useApi<any>(`/api/documents/${id}`);
  const [runs, setRuns] = useState<any[] | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const { busy, run } = useBusy();
  if (d.error) return <div className="alert danger"><Icon name="alert" />{d.error}</div>;
  if (!d.data) return <Spinner />;
  const doc = d.data;
  const s = doc.content.synthesis;
  const editable = doc.status === 'brouillon' && doc.template === 'lettre_liaison' && can(me, 'document.clinical');
  const canValidate = can(me, 'document.validate') && doc.status === 'brouillon';
  const [label, tone] = DOC_STATUS[doc.status] ?? [doc.status, ''];
  const validate = () => run(async () => {
    const r = await api<any>(`/api/documents/${id}/validate`, 'POST', { confirmReviewed: true });
    setRuns(r.runs);
    toast('Document validé et signé');
    await d.reload();
  });
  return (
    <>
      <section className="card">
        <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
          <span className="li-ic" style={{ width: 48, height: 48, borderRadius: 14 }}><Icon name="file" size={22} /></span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1 style={{ fontSize: 20 }}>{doc.title}</h1>
            <div className="row" style={{ gap: 6, marginTop: 8 }}>
              <span className={`badge ${tone}`}>{label}</span>
              {doc.aiAssisted && <span className="badge accent"><Icon name="sparkles" size={13} />Assisté par IA</span>}
              <span className={`badge ${doc.integrity ? 'ok' : 'danger'}`} title="Empreinte SHA-256 du contenu"><Icon name={doc.integrity ? 'shield' : 'alert'} size={13} />{doc.integrity ? 'Intégrité vérifiée' : 'Intégrité rompue'}</span>
              <span className="xs muted">v{doc.version} · {fmtDateTime(doc.createdAt)}</span>
            </div>
          </div>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn ghost" onClick={() => window.open(`/api/documents/${id}/print`, '_blank', 'noopener')}><Icon name="printer" size={18} />Imprimer</button>
          {doc.encounterId && <a className="btn ghost only-desktop" href={`#/sejours/${doc.encounterId}`}>Retour au séjour</a>}
        </div>
      </section>
      <Runs runs={runs} />
      <div className={editable || canValidate ? 'grid-side' : ''}>
        <div className="doc-frame" dangerouslySetInnerHTML={{ __html: doc.content.html }} />
        {(editable || canValidate) && (
          <div>
            {editable && s && <SynthesisEditor id={id} s={s} sources={doc.content.sources ?? []} onSaved={() => void d.reload()} />}
            {canValidate && (
              <Card title="Validation" icon="check">
                <label className="check"><input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />J'ai relu l'intégralité du document et j'en assume le contenu.</label>
                {doc.template === 'lettre_liaison' && <p className="xs muted">Après validation : envoi automatique au médecin traitant par MSSanté et versement au DMP si l'identité est qualifiée.</p>}
              </Card>
            )}
          </div>
        )}
      </div>
      {canValidate && (
        <div className="actionbar">
          <button className="btn primary" disabled={!reviewed || busy} onClick={validate}><Icon name="check" size={18} />{reviewed ? 'Valider et signer' : 'Cochez la relecture pour valider'}</button>
        </div>
      )}
    </>
  );
}

function SynthesisEditor({ id, s, sources, onSaved }: { id: string; s: any; sources: any[]; onSaved: () => void }) {
  const [paras, setParas] = useState<{ text: string; sources: string[] }[]>(s.paragraphs);
  const [follow, setFollow] = useState((s.followUp ?? []).join('\n'));
  const [vig, setVig] = useState((s.vigilance ?? []).join('\n'));
  const [src, setSrc] = useState<any | null>(null);
  const { busy, run } = useBusy();
  const srcOf = (sid: string) => sources.find((x) => x.id === sid);
  const save = () => run(async () => {
    const r = await api<any>(`/api/documents/${id}/synthesis`, 'PUT', { synthesis: { ...s, paragraphs: paras, followUp: follow.split('\n').filter((x: string) => x.trim()), vigilance: vig.split('\n').filter((x: string) => x.trim()) } });
    toast(r.warnings.length ? `Enregistré — ${r.warnings.length} alerte(s)` : 'Enregistré, aucune alerte');
    onSaved();
  });
  const redraft = () => run(async () => {
    const r = await api<any>(`/api/documents/${id}/redraft`, 'POST', {});
    toast(r.mode === 'ia' ? 'Nouvelle synthèse rédigée par Mistral' : 'IA indisponible : synthèse extractive');
    window.location.reload();
  });
  return (
    <Card title="Synthèse assistée" icon="sparkles" actions={<button className="btn ai small" disabled={busy} onClick={redraft}><Icon name="refresh" size={15} />Réécrire</button>}>
      <p className="xs muted">Rédigée par {s.generatedBy}. Touchez une étiquette pour lire la note d'origine.</p>
      {s.warnings?.length > 0 && <div className="alert warn"><Icon name="alert" /><div><b>Contrôles automatiques</b><ul style={{ margin: '4px 0 0 16px', padding: 0 }}>{s.warnings.map((w: string, i: number) => <li key={i}>{w}</li>)}</ul></div></div>}
      {paras.map((p, i) => (
        <div key={i} style={{ marginBottom: 12 }}>
          <textarea rows={4} value={p.text} onChange={(e) => setParas(paras.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
          <div style={{ marginTop: 5 }}>{p.sources.map((sid) => <button key={sid} className="src-chip" style={{ border: 0 }} onClick={() => setSrc(srcOf(sid) ?? { id: sid, label: 'Source inconnue', text: '' })}>{sid}</button>)}</div>
        </div>
      ))}
      <Field label="Suites à donner (une par ligne)"><textarea rows={3} value={follow} onChange={(e) => setFollow(e.target.value)} /></Field>
      <div style={{ height: 10 }} />
      <Field label="Points de vigilance (un par ligne)"><textarea rows={2} value={vig} onChange={(e) => setVig(e.target.value)} /></Field>
      <button className="btn block" style={{ marginTop: 12 }} disabled={busy} onClick={save}>Enregistrer les modifications</button>
      <p className="xs muted" style={{ marginTop: 10 }}>Identité, allergies et traitements du document proviennent des données structurées et ne sont jamais générés.</p>
      {src && <Modal title={`Source ${src.id}`} onClose={() => setSrc(null)}><p className="small muted">{src.label}</p><p style={{ whiteSpace: 'pre-line' }}>{src.text || '—'}</p></Modal>}
    </Card>
  );
}
