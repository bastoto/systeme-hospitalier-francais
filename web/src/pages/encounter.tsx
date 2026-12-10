import { useState } from 'react';
import { api, age, BED_LABEL, Card, Empty, ENC_STATUS, Field, fmtDateTime, go, IdStatus, Runs, since, toast, Tri, useApi, useBusy } from '../ui.tsx';
import { can, type Me } from '../App.tsx';

const KIND_LABEL: Record<string, string> = { note: 'Notes et observations', allergie: 'Allergies', traitement: 'Traitements', diagnostic: 'Diagnostics', resultat: 'Résultats', constantes: 'Constantes' };
const DEST: Record<string, string> = { domicile: 'Retour à domicile', transfert_mco: 'Transfert en court séjour', smr: 'SMR (soins de suite et réadaptation)', ehpad: 'Retour en EHPAD', had: 'HAD', autre: 'Autre' };

export function EncounterPage({ me, id }: { me: Me; id: string }) {
  const r = useApi<any>(`/api/encounters/${id}`);
  const [tab, setTab] = useState('resume');
  const [runs, setRuns] = useState<any[] | null>(null);
  if (r.error) return <div className="alert danger">{r.error}</div>;
  if (!r.data) return null;
  const { encounter: e, patient: p, clinicalAccess } = r.data;
  const done = (x?: any[]) => { if (x) setRuns(x); void r.reload(); };
  const tabs: [string, string, boolean][] = [
    ['resume', 'Résumé', true],
    ['tri', 'Tri IOA', can(me, 'encounter.triage') && e.kind === 'urgence'],
    ['clinique', 'Dossier clinique', can(me, 'clinical.read')],
    ['sortie', 'Sortie', can(me, 'encounter.discharge')],
    ['documents', 'Documents', true],
  ];
  return (
    <>
      <div className="topbar">
        <div>
          <h1><a href={`#/patients/${p.id}`}>{p.name}</a> <span className="muted" style={{ fontWeight: 400, fontSize: 16 }}>{age(p.birthDate)} ans · {p.sex}</span></h1>
          <p className="sub">{e.kind === 'urgence' ? 'Passage aux urgences' : 'Hospitalisation'} · {e.unit} · arrivé(e) {fmtDateTime(e.arrivalAt)} (il y a {since(e.arrivalAt)}) · <span className="badge">{ENC_STATUS[e.status]}</span> · <IdStatus s={p.status} /> {e.triageLevel && <Tri level={e.triageLevel} />}</p>
        </div>
        <div className="row">{r.data.bed && <span className="badge brand">{r.data.bed.label} · {BED_LABEL[r.data.bed.status]}</span>}</div>
      </div>
      <div className="tabs">{tabs.filter((t) => t[2]).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      <Runs runs={runs} />
      {tab === 'resume' && <Summary me={me} data={r.data} onDone={done} />}
      {tab === 'tri' && <Triage e={e} onDone={(x) => { done(x); setTab('resume'); }} />}
      {tab === 'clinique' && (clinicalAccess ? <Clinical me={me} data={r.data} onDone={() => void r.reload()} /> : <BreakGlass patientId={p.id} onDone={() => void r.reload()} />)}
      {tab === 'sortie' && (clinicalAccess ? <Discharge e={e} onDone={done} /> : <BreakGlass patientId={p.id} onDone={() => void r.reload()} />)}
      {tab === 'documents' && <Documents me={me} data={r.data} onDone={() => void r.reload()} />}
    </>
  );
}

function Summary({ me, data, onDone }: { me: Me; data: any; onDone: (runs?: any[]) => void }) {
  const { encounter: e, identity: i } = data;
  const beds = useApi<any[]>(can(me, 'bed.update') ? `/api/beds` : null);
  const [bedId, setBedId] = useState('');
  const { busy, run } = useBusy();
  const free = (beds.data ?? []).filter((b) => b.status === 'libre' && (b.capacity_state === 'ouvert' || b.capacity_state === 'supplementaire'));
  const assign = () => run(async () => { await api(`/api/encounters/${e.id}/bed`, 'POST', { bedId }); toast('Lit affecté'); onDone(); });
  const discharge = () => run(async () => { const r = await api<any>(`/api/encounters/${e.id}/discharge`, 'POST', {}); toast('Sortie enregistrée'); onDone(r.runs); });
  return (
    <div className="grid2">
      <Card title="Séjour">
        <dl className="kv2">
          <dt>Motif</dt><dd>{e.data.reason}</dd>
          {e.data.arrivalMode && <><dt>Mode d'arrivée</dt><dd>{e.data.arrivalMode}</dd></>}
          {e.data.triage && <><dt>Tri IOA</dt><dd><Tri level={e.data.triage.level} /> par {e.data.triage.by}, {fmtDateTime(e.data.triage.at)}<div className="small muted">{Object.entries(e.data.triage.vitals ?? {}).map(([k, v]) => `${k} ${v}`).join(' · ')}{e.data.triage.pain ? ` · EVA ${e.data.triage.pain}` : ''}</div></dd></>}
          {e.data.dischargePlan && <><dt>Sortie prévue</dt><dd>{fmtDateTime(e.data.dischargePlan.plannedAt)} — {DEST[e.data.dischargePlan.destination]}</dd></>}
          {e.dischargedAt && <><dt>Sortie</dt><dd>{fmtDateTime(e.dischargedAt)}</dd></>}
          <dt>Médecin traitant</dt><dd>{i.gp?.name ?? <span className="badge warn">inconnu</span>}</dd>
        </dl>
        {e.status !== 'sorti' && (can(me, 'encounter.discharge') || can(me, 'bed.manage')) && (
          <div className="row" style={{ marginTop: 12 }}><button className="btn danger" disabled={busy} onClick={discharge}>Enregistrer la sortie effective</button></div>
        )}
      </Card>
      <div>
        {can(me, 'bed.update') && e.status !== 'sorti' && (
          <Card title="Lit">
            <p className="small muted" style={{ marginTop: 0 }}>{data.bed ? `Actuellement : ${data.bed.label} (${BED_LABEL[data.bed.status]})` : 'Aucun lit affecté.'}</p>
            <div className="row">
              <select style={{ maxWidth: 300 }} value={bedId} onChange={(x) => setBedId(x.target.value)}>
                <option value="">Choisir un lit libre…</option>
                {free.map((b) => <option key={b.id} value={b.id}>{b.unit} · {b.label}</option>)}
              </select>
              <button className="btn" disabled={!bedId || busy} onClick={assign}>Affecter</button>
            </div>
          </Card>
        )}
        <Card title="Mouvements">
          <table className="t"><tbody>{data.movements.map((m: any) => <tr key={m.id}><td>{fmtDateTime(m.at)}</td><td>{m.kind}</td><td>{[m.from_unit, m.to_unit].filter(Boolean).join(' → ')}</td><td className="small muted">{m.bed_id ?? ''}</td></tr>)}</tbody></table>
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
    <Card title="Tri infirmier (échelle FRENCH)">
      <p className="small muted" style={{ marginTop: 0 }}>Le tri reste une décision infirmière : la plateforme ne propose pas de niveau. L'identité est déjà connue, rien n'est ressaisi.</p>
      <div className="form">
        <Field label="Niveau de tri *"><select value={f.level} onChange={(x) => setF({ ...f, level: x.target.value })}><option value="">—</option>{['1', '2', '3A', '3B', '4', '5'].map((l) => <option key={l} value={l}>Tri {l}</option>)}</select></Field>
        <Field label="Tension artérielle"><input value={f.TA} onChange={(x) => setF({ ...f, TA: x.target.value })} placeholder="120/80" /></Field>
        <Field label="Fréquence cardiaque"><input value={f.FC} onChange={(x) => setF({ ...f, FC: x.target.value })} /></Field>
        <Field label="SpO2"><input value={f.SpO2} onChange={(x) => setF({ ...f, SpO2: x.target.value })} /></Field>
        <Field label="Température"><input value={f.T} onChange={(x) => setF({ ...f, T: x.target.value })} /></Field>
        <Field label="Fréquence respiratoire"><input value={f.FR} onChange={(x) => setF({ ...f, FR: x.target.value })} /></Field>
        <Field label="Douleur (EVA)"><input value={f.pain} onChange={(x) => setF({ ...f, pain: x.target.value })} placeholder="6/10" /></Field>
        <Field label="Observation IOA" wide><textarea rows={3} value={f.note} onChange={(x) => setF({ ...f, note: x.target.value })} /></Field>
      </div>
      <div className="row" style={{ marginTop: 12 }}><button className="btn" disabled={!f.level || busy} onClick={save}>Enregistrer le tri</button></div>
    </Card>
  );
}

function BreakGlass({ patientId, onDone }: { patientId: string; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const { busy, run } = useBusy();
  const go2 = () => run(async () => { await api(`/api/patients/${patientId}/break-glass`, 'POST', { reason }); toast('Accès accordé pour 1 heure — tracé et signalé'); onDone(); });
  return (
    <Card title="Accès restreint">
      <div className="alert warn">Ce patient n'est pas pris en charge par votre équipe. Le dossier clinique est réservé à l'équipe de soins (secret médical, art. L1110-4 CSP).</div>
      <p className="small">En cas d'urgence, vous pouvez déclencher un <b>bris de glace</b> : accès d'une heure, motivé, enregistré dans le journal d'audit et visible du RSSI / DPO.</p>
      <div className="row"><input style={{ maxWidth: 480 }} placeholder="Motif (ex. : avis spécialisé demandé en urgence par le médecin des urgences)" value={reason} onChange={(e) => setReason(e.target.value)} /><button className="btn danger" disabled={busy || reason.trim().length < 10} onClick={go2}>Bris de glace</button></div>
    </Card>
  );
}

function Clinical({ me, data, onDone }: { me: Me; data: any; onDone: () => void }) {
  const { encounter: e, patient: p, clinical } = data;
  const [kind, setKind] = useState('note');
  const [f, setF] = useState<Record<string, string>>({});
  const { busy, run } = useBusy();
  const fields: Record<string, [string, string][]> = {
    note: [['title', 'Titre'], ['text', 'Texte']],
    allergie: [['substance', 'Substance'], ['reaction', 'Réaction']],
    traitement: [['name', 'Médicament'], ['dose', 'Posologie'], ['duration', 'Durée'], ['context', 'Contexte (domicile / sejour / sortie)'], ['change', 'Modification du traitement habituel']],
    diagnostic: [['label', 'Diagnostic']],
    resultat: [['label', 'Examen'], ['value', 'Valeur'], ['comment', 'Commentaire']],
  };
  const add = () => run(async () => {
    await api(`/api/patients/${p.id}/clinical`, 'POST', { encounterId: e.id, kind, data: f });
    setF({});
    toast('Ajouté au dossier');
    onDone();
  });
  const remove = (id: string) => run(async () => { await api(`/api/clinical/${id}`, 'DELETE'); onDone(); });
  const groups = ['allergie', 'diagnostic', 'traitement', 'resultat', 'constantes', 'note'];
  return (
    <div className="grid2">
      <div>
        {groups.map((g) => {
          const list = clinical.filter((c: any) => c.kind === g);
          if (!list.length) return null;
          return (
            <Card key={g} title={KIND_LABEL[g]}>
              {list.map((c: any) => (
                <div key={c.id} className="task">
                  <div className="body">
                    {g === 'note' && <><b>{c.data.title}</b><div className="detail" style={{ color: 'inherit' }}>{c.data.text}</div></>}
                    {g === 'allergie' && <><b>{c.data.substance}</b> — {c.data.reaction}</>}
                    {g === 'traitement' && <><b>{c.data.name}</b> — {c.data.dose} {c.data.duration && `· ${c.data.duration}`} <span className="badge">{c.data.context}</span>{c.data.change && <div className="small muted">{c.data.change}</div>}</>}
                    {g === 'diagnostic' && <b>{c.data.label}</b>}
                    {g === 'resultat' && <><b>{c.data.label}</b> : {c.data.value} <span className="muted">{c.data.comment}</span></>}
                    {g === 'constantes' && <>{Object.entries(c.data).map(([k, v]) => `${k} ${v}`).join(' · ')}</>}
                    <div className="small muted">{c.authorRole} · {fmtDateTime(c.createdAt)}</div>
                  </div>
                  {can(me, 'clinical.write') && <button className="btn ghost small" onClick={() => remove(c.id)}>Retirer</button>}
                </div>
              ))}
            </Card>
          );
        })}
        {!clinical.length && <Empty>Dossier clinique vide pour ce séjour.</Empty>}
      </div>
      {can(me, 'clinical.write') && (
        <Card title="Ajouter au dossier">
          <div className="row" style={{ marginBottom: 10 }}>{Object.keys(fields).map((k) => <button key={k} className={`btn small ${kind === k ? '' : 'ghost'}`} onClick={() => { setKind(k); setF({}); }}>{KIND_LABEL[k]}</button>)}</div>
          <div className="form">
            {fields[kind].map(([k, l]) => (
              <Field key={k} label={l} wide={k === 'text'}>
                {k === 'text' ? <textarea rows={6} value={f[k] ?? ''} onChange={(x) => setF({ ...f, [k]: x.target.value })} />
                  : k === 'context' ? <select value={f[k] ?? ''} onChange={(x) => setF({ ...f, [k]: x.target.value })}><option value="">—</option><option value="domicile">Traitement habituel</option><option value="sejour">Pendant le séjour</option><option value="sortie">Traitement de sortie</option></select>
                  : <input value={f[k] ?? ''} onChange={(x) => setF({ ...f, [k]: x.target.value })} />}
              </Field>
            ))}
          </div>
          <div className="row" style={{ marginTop: 12 }}><button className="btn" disabled={busy || !Object.values(f).some((v) => v.trim())} onClick={add}>Ajouter</button></div>
        </Card>
      )}
    </div>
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
    toast('Sortie planifiée : le dossier de sortie est préparé');
    onDone(r.runs);
  });
  return (
    <Card title="Préparer la sortie">
      <p className="small muted" style={{ marginTop: 0 }}>Une seule saisie : la plateforme prépare le bulletin de situation, la lettre de liaison (synthèse rédigée par Mistral, à valider), le bon de transport, l'arrêt de travail et la demande de SMR, puis prévient le gestionnaire de lits.</p>
      <div className="form">
        <Field label="Destination"><select value={f.destination} onChange={(x) => setF({ ...f, destination: x.target.value })}>{Object.entries(DEST).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        <Field label="Date et heure de sortie"><input type="datetime-local" value={f.plannedAt} onChange={(x) => setF({ ...f, plannedAt: x.target.value })} /></Field>
        <Field label="Établissement / précision"><input value={f.destinationDetail} onChange={(x) => setF({ ...f, destinationDetail: x.target.value })} /></Field>
        <Field label="Suivi prévu" wide><input value={f.followUp} onChange={(x) => setF({ ...f, followUp: x.target.value })} placeholder="Consultation de contrôle, examens à prévoir…" /></Field>
        <label className="check"><input type="checkbox" checked={f.transport} onChange={(x) => setF({ ...f, transport: x.target.checked })} /> Transport sanitaire</label>
        {f.transport && <>
          <Field label="Mode"><select value={f.mode} onChange={(x) => setF({ ...f, mode: x.target.value })}><option value="vsl">VSL</option><option value="taxi_conventionne">Taxi conventionné</option><option value="ambulance">Ambulance</option></select></Field>
          <Field label="Justification"><input value={f.reason} onChange={(x) => setF({ ...f, reason: x.target.value })} /></Field>
          <label className="check"><input type="checkbox" checked={f.seated} onChange={(x) => setF({ ...f, seated: x.target.checked })} /> Position assise</label>
        </>}
        <label className="check wide"><input type="checkbox" checked={f.workStop} onChange={(x) => setF({ ...f, workStop: x.target.checked })} /> Arrêt de travail</label>
        {f.workStop && <Field label="Nombre de jours"><input type="number" min={1} value={f.days} onChange={(x) => setF({ ...f, days: x.target.value })} /></Field>}
      </div>
      <div className="row" style={{ marginTop: 14 }}><button className="btn ai" disabled={busy} onClick={save}>{busy ? 'Préparation du dossier de sortie…' : 'Planifier la sortie et préparer les documents'}</button></div>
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
      <Card title="Documents du séjour">
        {data.documents.length ? (
          <table className="t"><tbody>{data.documents.map((d: any) => (
            <tr key={d.id} className="click" onClick={() => go(`/documents/${d.id}`)}>
              <td>{d.title}{d.ai_assisted ? <span className="badge brand" style={{ marginLeft: 6 }}>IA</span> : null}</td>
              <td className="small">{fmtDateTime(d.created_at)}</td>
              <td><span className={`badge ${d.status === 'brouillon' ? 'warn' : 'ok'}`}>{d.status}</span></td>
            </tr>))}</tbody></table>
        ) : <Empty>Aucun document.</Empty>}
      </Card>
      <Card title="Générer (pré-rempli, zéro ressaisie)">
        {data.templates.map((t: any) => {
          const allowed = can(me, t.category === 'clinique' ? 'document.clinical' : 'document.admin');
          return (
            <div key={t.id} className="task">
              <div className="body"><b>{t.title}</b>{t.validation && <span className="badge warn" style={{ marginLeft: 6 }}>validation médicale</span>}<div className="detail">{t.description}</div></div>
              <button className="btn small" disabled={busy || !t.available || !allowed} title={!t.available ? 'Non applicable à ce séjour' : !allowed ? 'Réservé' : ''} onClick={() => gen(t.id)}>Générer</button>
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
  if (d.error) return <div className="alert danger">{d.error}</div>;
  if (!d.data) return null;
  const doc = d.data;
  const s = doc.content.synthesis;
  const editable = doc.status === 'brouillon' && doc.template === 'lettre_liaison' && can(me, 'document.clinical');
  const validate = () => run(async () => {
    const r = await api<any>(`/api/documents/${id}/validate`, 'POST', { confirmReviewed: true });
    setRuns(r.runs);
    toast('Document validé');
    await d.reload();
  });
  return (
    <>
      <div className="topbar">
        <div>
          <h1>{doc.title}</h1>
          <p className="sub">
            <span className={`badge ${doc.status === 'brouillon' ? 'warn' : 'ok'}`}>{doc.status}</span> · créé le {fmtDateTime(doc.createdAt)} · version {doc.version}
            {doc.validatedAt && ` · validé le ${fmtDateTime(doc.validatedAt)}`} · <span className={`badge ${doc.integrity ? 'ok' : 'danger'}`} title="Empreinte SHA-256 du contenu">{doc.integrity ? 'intégrité vérifiée' : 'intégrité rompue'}</span>
          </p>
        </div>
        <div className="row">
          {doc.encounterId && <a className="btn ghost" href={`#/sejours/${doc.encounterId}`}>Retour au séjour</a>}
          <button className="btn" onClick={() => window.open(`/api/documents/${id}/print`, '_blank', 'noopener')}>Imprimer</button>
        </div>
      </div>
      <Runs runs={runs} />
      <div className={editable || doc.status === 'brouillon' ? 'grid2' : ''}>
        <div className="doc-frame" dangerouslySetInnerHTML={{ __html: doc.content.html }} />
        {(editable || (doc.status === 'brouillon' && can(me, 'document.validate'))) && (
          <div>
            {editable && s && <SynthesisEditor id={id} s={s} sources={doc.content.sources ?? []} onSaved={() => void d.reload()} />}
            {can(me, 'document.validate') && doc.status === 'brouillon' && (
              <Card title="Validation">
                <label className="check"><input type="checkbox" checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} /> J'ai relu l'intégralité du document et j'en assume le contenu.</label>
                <div className="row" style={{ marginTop: 10 }}><button className="btn" disabled={!reviewed || busy} onClick={validate}>Valider et signer</button></div>
                {doc.template === 'lettre_liaison' && <p className="small muted">Après validation : envoi automatique au médecin traitant par MSSanté et versement au DMP si l'identité est qualifiée.</p>}
              </Card>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function SynthesisEditor({ id, s, sources, onSaved }: { id: string; s: any; sources: any[]; onSaved: () => void }) {
  const [paras, setParas] = useState<{ text: string; sources: string[] }[]>(s.paragraphs);
  const [follow, setFollow] = useState((s.followUp ?? []).join('\n'));
  const [vig, setVig] = useState((s.vigilance ?? []).join('\n'));
  const { busy, run } = useBusy();
  const srcText = (sid: string) => sources.find((x) => x.id === sid);
  const save = () => run(async () => {
    const r = await api<any>(`/api/documents/${id}/synthesis`, 'PUT', { synthesis: { ...s, paragraphs: paras, followUp: follow.split('\n').filter((x: string) => x.trim()), vigilance: vig.split('\n').filter((x: string) => x.trim()) } });
    toast(r.warnings.length ? `Enregistré — ${r.warnings.length} alerte(s)` : 'Enregistré, aucune alerte');
    onSaved();
  });
  const redraft = () => run(async () => {
    const r = await api<any>(`/api/documents/${id}/redraft`, 'POST', {});
    toast(r.mode === 'ia' ? 'Nouvelle synthèse rédigée par Mistral' : 'IA indisponible : synthèse extractive');
    onSaved();
    window.location.reload();
  });
  return (
    <Card title="Synthèse du séjour (assistée)" actions={<button className="btn ai small" disabled={busy} onClick={redraft}>Rédiger à nouveau</button>}>
      <p className="small muted" style={{ marginTop: 0 }}>Rédigée par {s.generatedBy}. Chaque paragraphe cite ses sources : survolez une étiquette pour lire la note d'origine.</p>
      {s.warnings?.length > 0 && <div className="alert warn"><b>Contrôles automatiques :</b><ul style={{ margin: '4px 0 0 18px', padding: 0 }}>{s.warnings.map((w: string, i: number) => <li key={i}>{w}</li>)}</ul></div>}
      {paras.map((p, i) => (
        <div key={i} style={{ marginBottom: 10 }}>
          <textarea rows={4} value={p.text} onChange={(e) => setParas(paras.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
          <div style={{ marginTop: 3 }}>{p.sources.map((sid) => <span key={sid} className="src-chip" title={srcText(sid) ? `${srcText(sid).label}\n\n${srcText(sid).text}` : 'Source inconnue'}>{sid}</span>)}</div>
        </div>
      ))}
      <Field label="Suites à donner (une par ligne)"><textarea rows={3} value={follow} onChange={(e) => setFollow(e.target.value)} /></Field>
      <div style={{ height: 8 }} />
      <Field label="Points de vigilance (un par ligne)"><textarea rows={2} value={vig} onChange={(e) => setVig(e.target.value)} /></Field>
      <div className="row" style={{ marginTop: 10 }}><button className="btn" disabled={busy} onClick={save}>Enregistrer les modifications</button></div>
      <h3>Sources disponibles</h3>
      {sources.map((x) => <div key={x.id} className="small" style={{ marginBottom: 6 }}><span className="src-chip">{x.id}</span> <b>{x.label}</b><div className="muted">{x.text}</div></div>)}
      <p className="small muted">Identité, allergies et traitements du document proviennent des données structurées et ne sont jamais générés.</p>
    </Card>
  );
}
