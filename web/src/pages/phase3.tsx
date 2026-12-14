import { useRef, useState } from 'react';
import { api, Card, Empty, Field, fmtDate, fmtDateTime, fmtTime, go, Icon, ListItem, Modal, PageHeader, RTable, since, Spinner, Stat, toast, useApi, useBusy } from '../ui.tsx';
import { can, type Me } from '../App.tsx';

/* Phase 3: imaging requests, blood products, medication reconciliation, rosters, RCP/PPS,
   birth data set, serious adverse events, Voxtral dictation. */

const todayISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
const addDays = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const frDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });

/* ---------------- Examens tab: imaging and blood products ---------------- */

const IMG_TONE: Record<string, string> = { demandee: 'warn', validee: 'brand', refusee: 'danger', realisee: 'info', cr_disponible: 'ok' };

export function ExamensTab({ me, data }: { me: Me; data: any }) {
  return <div className="grid2"><div><ImagingCard me={me} data={data} /></div><div><BloodCard me={me} data={data} /></div></div>;
}

function ImagingCard({ me, data }: { me: Me; data: any }) {
  const e = data.encounter;
  const d = useApi<any>(`/api/encounters/${e.id}/imaging`);
  const meta = useApi<any>('/api/imaging/meta');
  const [f, setF] = useState({ situation: '', modality: '', urgency: 'jour', question: '', pregnancy: '' });
  const [open, setOpen] = useState(false);
  const { busy, run } = useBusy();
  if (!d.data || !meta.data) return <Card title="Imagerie" icon="scan"><Spinner /></Card>;
  const sit = meta.data.situations[f.situation];
  const ctx = d.data.context;
  return (
    <Card title="Imagerie" icon="scan" actions={can(me, 'imaging.request') && e.status !== 'sorti' && <button className="btn soft small" onClick={() => setOpen(true)}><Icon name="plus" size={15} />Demande</button>}>
      {d.data.requests.length ? d.data.requests.map((r: any) => (
        <div key={r.id} className="task">
          <div className="body">
            <div className="row" style={{ gap: 6 }}><span className="t">{r.modality} — {r.situationLabel}</span><span className={`badge ${IMG_TONE[r.status]}`}>{r.statusLabel}</span>{r.telerad && <span className="badge accent">téléradiologie</span>}</div>
            <div className="detail">{r.question}</div>
            {r.protocol && <div className="xs muted">Protocole : {r.protocol} (Dr {r.radiologistName})</div>}
            {r.decisionNote && <div className="xs muted">Radiologue : {r.decisionNote}</div>}
            {r.conclusion && <div className="alert ok" style={{ margin: '6px 0 0' }}><Icon name="check" size={16} /><div className="small"><b>Conclusion :</b> {r.conclusion}{r.seenAt ? <span className="xs muted"> — vu {fmtTime(r.seenAt)}</span> : ''}</div></div>}
            {r.warnings.length > 0 && r.status === 'demandee' && <div className="xs txt-danger" style={{ marginTop: 4 }}>{r.warnings.join(' ')}</div>}
          </div>
          {r.status === 'cr_disponible' && !r.seenAt && <button className="btn primary small" disabled={busy} onClick={() => run(async () => { await api(`/api/imaging/${r.id}/seen`, 'POST', {}); toast('Résultat pris en compte (horodaté)'); await d.reload(); })}>Vu</button>}
        </div>
      )) : <Empty icon="scan">Aucune demande d'imagerie.</Empty>}
      {open && (
        <Modal title="Demande d'imagerie structurée" onClose={() => setOpen(false)}>
          <div className="alert info"><Icon name="zap" size={18} /><div className="small">Repris du dossier, sans saisie : créatinine {ctx.creatinine ? `${ctx.creatinine.value} (${fmtDate(ctx.creatinine.at)})` : <b>absente</b>}, allergies {ctx.allergies.join(', ') || 'aucune'}{ctx.anticoagulant ? `, anticoagulant : ${ctx.anticoagulant}` : ''}.</div></div>
          <div className="form">
            <Field label="Situation clinique" wide><select value={f.situation} onChange={(x) => setF({ ...f, situation: x.target.value, modality: meta.data.situations[x.target.value]?.modalities[0] ?? '' })}><option value="">Choisir…</option>{Object.entries(meta.data.situations as Record<string, any>).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
            {sit && <Field label="Examen"><select value={f.modality} onChange={(x) => setF({ ...f, modality: x.target.value })}>{sit.modalities.map((m: string) => <option key={m}>{m}</option>)}</select></Field>}
            <Field label="Délai"><select value={f.urgency} onChange={(x) => setF({ ...f, urgency: x.target.value })}>{Object.entries(meta.data.urgency as Record<string, string>).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            {ctx.pregnancy === 'a_renseigner' && <Field label="Grossesse"><select value={f.pregnancy} onChange={(x) => setF({ ...f, pregnancy: x.target.value })}><option value="">À renseigner…</option><option value="non">Non (exclue)</option><option value="oui">Oui</option><option value="inconnu">Inconnu</option></select></Field>}
            <Field label="Question clinique (ce que l'examen doit trancher)" wide><textarea rows={3} value={f.question} onChange={(x) => setF({ ...f, question: x.target.value })} /></Field>
          </div>
          <p className="xs muted">Le radiologue valide le protocole ou propose une alternative : la plateforme ne juge pas la pertinence (dispositif médical). Une demande de téléradiologie est générée depuis cette même demande, sans ressaisie.</p>
          <button className="btn primary block" style={{ marginTop: 10 }} disabled={busy || !f.situation || f.question.trim().length < 10} onClick={() => run(async () => { await api(`/api/encounters/${e.id}/imaging`, 'POST', f); toast('Demande envoyée au radiologue'); setOpen(false); await d.reload(); })}><Icon name="send" size={18} />Envoyer la demande</button>
        </Modal>
      )}
    </Card>
  );
}

const BLOOD_STEPS: [string, string][] = [['prescribed', 'Prescrite'], ['sent', 'Envoyée EFS'], ['delivered', 'Délivrée'], ['received', 'Réceptionnée'], ['transfused', 'Transfusée'], ['traced', 'Tracée']];

function BloodCard({ me, data }: { me: Me; data: any }) {
  const e = data.encounter;
  const d = useApi<any>(`/api/encounters/${e.id}/blood`);
  const meta = useApi<any>('/api/transfusion/meta');
  const [f, setF] = useState({ type: 'CGR', qty: '2', indication: '', urgency: 'P' });
  const [order, setOrder] = useState(false);
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const { busy, run } = useBusy();
  if (!d.data || !meta.data) return <Card title="Produits sanguins" icon="droplet"><Spinner /></Card>;
  const pt = d.data.pretransfusion;
  const step = (id: string, path: string, msg: string, body: unknown = {}) => run(async () => { await api(`/api/blood/${id}/${path}`, 'POST', body); toast(msg); await d.reload(); });
  return (
    <Card title="Produits sanguins labiles" icon="droplet" actions={can(me, 'blood.prescribe') && e.status !== 'sorti' && <button className="btn soft small" onClick={() => setOrder(true)}><Icon name="plus" size={15} />Commande</button>}>
      <div className="row" style={{ gap: 6, marginBottom: 8 }}>
        <span className={`badge ${pt.groups >= 2 ? 'ok' : 'warn'}`}>{pt.groups}/2 déterminations ABO-RH1</span>
        <span className={`badge ${pt.raiValid ? 'ok' : 'warn'}`}>RAI {pt.raiValid ? `valide (${fmtDateTime(pt.raiAt)})` : 'absente ou > 72 h'}</span>
        <span className={`badge ${['validee', 'qualifiee'].includes(pt.identity) ? 'ok' : 'danger'}`}>identité {pt.identity}</span>
      </div>
      {d.data.orders.length ? d.data.orders.map((o: any) => (
        <div key={o.id} className="task" style={{ flexWrap: 'wrap' }}>
          <div className="body" style={{ minWidth: 220 }}>
            <div className="row" style={{ gap: 6 }}><span className="t">{o.products.map((p: any) => `${p.qty} ${p.type}`).join(', ')}</span><span className="badge">{o.urgency}</span><span className="badge brand">{o.statusLabel}</span></div>
            <div className="detail">{o.indication} · prescrit par {o.prescriber}</div>
            <div className="row" style={{ gap: 4, marginTop: 6 }}>{BLOOD_STEPS.map(([k, l]) => <span key={k} className={`badge ${o.times[k] ? 'ok' : ''}`}>{l}{o.times[k] ? ` ${fmtTime(o.times[k])}` : ''}</span>)}</div>
            {o.products.some((p: any) => p.lots) && <div className="xs muted" style={{ marginTop: 4 }}>Lots : {o.products.flatMap((p: any) => p.lots ?? []).join(', ')}</div>}
            {o.warnings.length > 0 && <div className="xs txt-danger" style={{ marginTop: 4 }}>{o.warnings.join(' ')}</div>}
            {o.status === 'receptionnee' && can(me, 'blood.handle') && (
              <div className="stack" style={{ gap: 0, marginTop: 8 }}>
                <b className="small">Contrôle ultime au lit du patient (acte réglementé, réalisé par vous)</b>
                {Object.entries(meta.data.bedside as Record<string, string>).map(([k, l]) => <label key={k} className="check small"><input type="checkbox" checked={Boolean(checks[k])} onChange={(x) => setChecks({ ...checks, [k]: x.target.checked })} />{l}</label>)}
                <button className="btn primary small" disabled={busy} onClick={() => step(o.id, 'bedside', 'Contrôle ultime conforme : transfusion horodatée', { checks })}>Contrôles réalisés et conformes : transfuser</button>
              </div>
            )}
          </div>
          <div className="row" style={{ gap: 6 }}>
            {o.status === 'envoyee' && <button className="btn ghost small" disabled={busy} onClick={() => step(o.id, 'deliver', 'Démo : délivrance par l\'EFS')}>Démo : EFS délivre</button>}
            {o.status === 'delivree' && can(me, 'blood.handle') && <button className="btn primary small" disabled={busy} onClick={() => step(o.id, 'receive', 'Réception horodatée')}>Réceptionner</button>}
            {o.status === 'transfusee' && can(me, 'blood.handle') && <button className="btn soft small" disabled={busy} onClick={() => step(o.id, 'trace', 'Traçabilité retournée à l\'EFS')}>Retourner la traçabilité</button>}
          </div>
        </div>
      )) : <Empty icon="droplet">Aucune commande.</Empty>}
      {order && (
        <Modal title="Commande électronique de PSL" onClose={() => setOrder(false)}>
          <p className="small muted">Envoyée à l'EFS depuis le dossier (identité et INS transmises), sans ordonnance papier ni étiquette collée. Hors urgence vitale, les deux déterminations de groupe et une RAI de moins de 72 h sont exigées.</p>
          <div className="form">
            <Field label="Produit"><select value={f.type} onChange={(x) => setF({ ...f, type: x.target.value })}>{Object.entries(meta.data.products as Record<string, string>).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Nombre"><input type="number" min={1} max={10} value={f.qty} onChange={(x) => setF({ ...f, qty: x.target.value })} /></Field>
            <Field label="Urgence" wide><select value={f.urgency} onChange={(x) => setF({ ...f, urgency: x.target.value })}>{Object.entries(meta.data.urgency as Record<string, string>).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Indication" wide><input value={f.indication} onChange={(x) => setF({ ...f, indication: x.target.value })} /></Field>
          </div>
          <button className="btn primary block" style={{ marginTop: 12 }} disabled={busy || f.indication.trim().length < 5} onClick={() => run(async () => { const r = await api<any>(`/api/encounters/${e.id}/blood`, 'POST', { products: [{ type: f.type, qty: Number(f.qty) }], indication: f.indication, urgency: f.urgency }); toast(r.warnings.length ? `Envoyée — ${r.warnings.length} alerte(s)` : 'Commande envoyée à l\'EFS'); setOrder(false); await d.reload(); })}><Icon name="send" size={18} />Envoyer à l'EFS</button>
        </Modal>
      )}
    </Card>
  );
}

/* ---------------- Médicaments tab: reconciliation ---------------- */

const KIND_LABEL: Record<string, [string, string]> = { omission: ['Omission', 'danger'], ajout: ['Ajout', 'info'], modification: ['Modification', 'warn'] };

export function MedsTab({ me, data }: { me: Me; data: any }) {
  const e = data.encounter;
  const d = useApi<any>(`/api/encounters/${e.id}/reconciliation`);
  const { busy, run } = useBusy();
  if (!d.data) return <Spinner />;
  const start = (phase: string) => run(async () => { await api(`/api/encounters/${e.id}/reconciliation`, 'POST', { phase }); toast('Sources chargées : DMP, DP, séjours précédents, prescription'); await d.reload(); });
  return (
    <>
      {can(me, 'reconcile.manage') && e.status !== 'sorti' && (
        <div className="row" style={{ gap: 8, marginBottom: 12 }}>
          {!d.data.items.some((x: any) => x.phase === 'entree') && <button className="btn primary" disabled={busy} onClick={() => start('entree')}><Icon name="pill" size={18} />Conciliation d'entrée</button>}
          {!d.data.items.some((x: any) => x.phase === 'sortie') && <button className="btn soft" disabled={busy} onClick={() => start('sortie')}><Icon name="door" size={18} />Conciliation de sortie</button>}
        </div>
      )}
      {d.data.items.length ? d.data.items.map((r: any) => <Reconciliation key={r.id} me={me} r={r} onChange={() => void d.reload()} />) : <Card><Empty icon="pill">Aucune conciliation pour ce séjour. Le pharmacien l'ouvre en un clic : toutes les sources sont déjà chargées.</Empty></Card>}
    </>
  );
}

function Reconciliation({ me, r, onChange }: { me: Me; r: any; onChange: () => void }) {
  const [add, setAdd] = useState({ name: '', dose: '' });
  const [comments, setComments] = useState<Record<string, string>>({});
  const { busy, run } = useBusy();
  const pharma = can(me, 'reconcile.manage') && r.status === 'en_cours';
  const doctor = can(me, 'reconcile.decide') && r.status === 'en_cours';
  const mol = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[\s,]/)[0];
  const confirmed = r.bmo.filter((l: any) => l.confirmed).map((l: any) => mol(l.name));
  const toggle = (name: string, on: boolean) => run(async () => { await api(`/api/reconciliation/${r.id}/bmo`, 'POST', { confirm: on ? [...confirmed, mol(name)] : confirmed.filter((x: string) => x !== mol(name)) }); onChange(); });
  return (
    <div className="grid-side">
      <div>
        <Card title={`Bilan médicamenteux optimisé — ${r.phase === 'sortie' ? 'sortie' : 'entrée'}`} icon="pill" actions={<span className={`badge ${r.status === 'validee' ? 'ok' : 'warn'}`}>{r.status === 'validee' ? `validée ${fmtDate(r.validatedAt)}` : 'en cours'}</span>}>
          <table className="grid-table">
            <thead><tr><th>Médicament</th><th>Posologie</th><th>Sources concordantes</th><th>Retenu</th></tr></thead>
            <tbody>{r.bmo.map((l: any) => (
              <tr key={l.name}><td><b>{l.name}</b></td><td className="small">{l.dose}</td><td className="small">{l.sources.map((s: string) => <span key={s} className="badge" style={{ marginRight: 4 }}>{s}</span>)}</td>
                <td><input type="checkbox" disabled={!pharma || busy} checked={l.confirmed} onChange={(x) => toggle(l.name, x.target.checked)} /></td></tr>
            ))}</tbody>
          </table>
          {pharma && (
            <div className="row" style={{ gap: 6, marginTop: 10 }}>
              <input placeholder="Ajout (entretien patient)…" value={add.name} onChange={(x) => setAdd({ ...add, name: x.target.value })} style={{ flex: 2 }} />
              <input placeholder="Posologie" value={add.dose} onChange={(x) => setAdd({ ...add, dose: x.target.value })} style={{ flex: 1 }} />
              <button className="btn small" disabled={busy || !add.name.trim()} onClick={() => run(async () => { await api(`/api/reconciliation/${r.id}/bmo`, 'POST', { confirm: confirmed, add }); setAdd({ name: '', dose: '' }); onChange(); })}>Ajouter</button>
            </div>
          )}
        </Card>
        <Card title={`Divergences avec la prescription (${r.discrepancies.length})`} icon="alert">
          {r.discrepancies.length ? r.discrepancies.map((x: any) => {
            const [l, t] = KIND_LABEL[x.kind];
            return (
              <div key={x.key} className="task" style={{ flexWrap: 'wrap' }}>
                <div className="body" style={{ minWidth: 220 }}>
                  <div className="row" style={{ gap: 6 }}><span className="t">{x.name}</span><span className={`badge ${t}`}>{l}</span>{x.decision && <span className={`badge ${x.decision === 'intentionnelle' ? 'ok' : 'danger'}`}>{x.decision === 'intentionnelle' ? 'intentionnelle' : 'à corriger'}</span>}</div>
                  <div className="detail">Domicile : {x.bmoDose ?? '—'} · Hôpital : {x.rxDose ?? '—'}</div>
                  {x.comment && <div className="xs muted">{x.comment} — {x.decidedBy}</div>}
                  {doctor && !x.decision && (
                    <div className="row" style={{ gap: 6, marginTop: 6 }}>
                      <input placeholder="Justification (si intentionnelle)" value={comments[x.key] ?? ''} onChange={(ev) => setComments({ ...comments, [x.key]: ev.target.value })} style={{ flex: 1, minWidth: 160 }} />
                      <button className="btn small" disabled={busy} onClick={() => run(async () => { await api(`/api/reconciliation/${r.id}/decide`, 'POST', { key: x.key, decision: 'intentionnelle', comment: comments[x.key] ?? '' }); onChange(); })}>Intentionnelle</button>
                      <button className="btn ghost small" disabled={busy} onClick={() => run(async () => { await api(`/api/reconciliation/${r.id}/decide`, 'POST', { key: x.key, decision: 'non_intentionnelle', comment: '' }); toast('À corriger dans la prescription'); onChange(); })}>À corriger</button>
                    </div>
                  )}
                </div>
              </div>
            );
          }) : <Empty icon="check">Aucune divergence.</Empty>}
          {pharma && <button className="btn primary block" style={{ marginTop: 10 }} disabled={busy} onClick={() => run(async () => { const x = await api<any>(`/api/reconciliation/${r.id}/validate`, 'POST', {}); toast(x.documentId ? 'Validée : fiche envoyée au pharmacien d\'officine (MSSanté)' : 'Conciliation validée'); onChange(); })}><Icon name="check" size={18} />Valider la conciliation</button>}
        </Card>
      </div>
      <div>
        <Card title="Sources chargées automatiquement" icon="zap">
          {r.sources.map((s: any) => (
            <div key={s.key} style={{ marginBottom: 10 }}>
              <b className="small">{s.label}</b>{s.detail && <span className="xs muted"> — {s.detail}</span>}
              {s.items.length ? <ul className="small" style={{ margin: '4px 0 0 16px', padding: 0 }}>{s.items.map((i: any, k: number) => <li key={k}>{i.name} — {i.dose}</li>)}</ul> : <div className="xs muted">Aucune ligne</div>}
            </div>
          ))}
          <p className="xs muted">Aucun conseil de posologie : le médecin statue sur chaque divergence.</p>
        </Card>
      </div>
    </div>
  );
}

/* ---------------- Dictation (Voxtral) in the clinical tab ---------------- */

export function DictationPanel({ me, data, onDone }: { me: Me; data: any; onDone: () => void }) {
  const e = data.encounter;
  const drafts = useApi<any[]>(`/api/encounters/${e.id}/dictation`);
  const st = useApi<any>('/api/dictation/status');
  const [mode, setMode] = useState('dictee');
  const [consent, setConsent] = useState({ informed: false, noObjection: false });
  const [text, setText] = useState('');
  const [rec, setRec] = useState(false);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const mr = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const { busy, run } = useBusy();
  if (!can(me, 'dictation.use') || e.status === 'sorti') return null;
  const consentOk = mode === 'dictee' || (consent.informed && consent.noObjection);
  const send = (body: Record<string, unknown>) => run(async () => {
    const r = await api<any>(`/api/encounters/${e.id}/dictation`, 'POST', { mode, consent, ...body });
    toast(r.source === 'voxtral' ? 'Transcrit par Voxtral : brouillon à relire' : 'Brouillon créé : à relire'); setText(''); await drafts.reload();
  });
  const startRec = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const m = new MediaRecorder(stream);
      chunks.current = [];
      m.ondataavailable = (ev) => chunks.current.push(ev.data);
      m.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: m.mimeType });
        const b64 = await new Promise<string>((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
        await send({ audioBase64: b64, mime: m.mimeType });
      };
      m.start(); mr.current = m; setRec(true);
    } catch { toast('Micro indisponible : saisissez le texte'); }
  };
  return (
    <Card title="Dictée et transcription (Voxtral)" icon="mic" actions={st.data && <span className={`badge ${st.data.ok ? 'ok' : 'warn'}`}>{st.data.ok ? 'Voxtral joignable' : 'mode dégradé'}</span>}>
      <div className="seg" style={{ marginBottom: 10 }}>
        <button className={mode === 'dictee' ? 'on' : ''} onClick={() => setMode('dictee')}>Dictée</button>
        <button className={mode === 'ambiant' ? 'on' : ''} onClick={() => setMode('ambiant')}>Consultation (ambiante)</button>
      </div>
      {mode === 'ambiant' && (
        <div className="alert warn"><Icon name="shield" size={18} /><div className="small">
          <label className="check small"><input type="checkbox" checked={consent.informed} onChange={(x) => setConsent({ ...consent, informed: x.target.checked })} />Le patient a été informé de l'enregistrement et de sa finalité</label>
          <label className="check small"><input type="checkbox" checked={consent.noObjection} onChange={(x) => setConsent({ ...consent, noObjection: x.target.checked })} />Il ne s'y oppose pas (recommandations HAS-CNIL)</label>
        </div></div>
      )}
      <div className="row" style={{ gap: 8 }}>
        {!rec ? <button className="btn primary small" disabled={busy || !consentOk} onClick={() => void startRec()}><Icon name="mic" size={16} />Enregistrer</button>
          : <button className="btn danger small" onClick={() => { mr.current?.stop(); setRec(false); }}><Icon name="close" size={16} />Arrêter et transcrire</button>}
        <span className="xs muted">L'audio est envoyé au modèle hébergé dans l'hôpital puis effacé ; rien n'entre au dossier sans votre validation.</span>
      </div>
      <Field label="Ou saisir / coller le texte (mode dégradé)" wide><textarea rows={3} value={text} onChange={(x) => setText(x.target.value)} /></Field>
      <button className="btn small" style={{ marginTop: 8 }} disabled={busy || !consentOk || text.trim().length < 5} onClick={() => send({ text })}>Créer le brouillon</button>
      {drafts.data?.map((dr) => (
        <div key={dr.id} className="task" style={{ flexWrap: 'wrap' }}>
          <div className="body" style={{ minWidth: 240 }}>
            <div className="row" style={{ gap: 6 }}><span className="t small">{dr.title}</span><span className="badge warn">brouillon</span><span className="badge">{dr.source === 'voxtral' ? 'Voxtral' : 'saisie'}</span>{dr.structuredBy && <span className="badge accent">mis en forme : {dr.structuredBy}</span>}</div>
            <textarea rows={4} style={{ marginTop: 6 }} value={edits[dr.id] ?? dr.text} onChange={(x) => setEdits({ ...edits, [dr.id]: x.target.value })} />
          </div>
          <div className="row" style={{ gap: 6 }}>
            <button className="btn primary small" disabled={busy} onClick={() => run(async () => { await api(`/api/dictation/${dr.id}/validate`, 'POST', { text: edits[dr.id] ?? dr.text }); toast('Note validée et ajoutée au dossier'); await drafts.reload(); onDone(); })}>Valider</button>
            <button className="btn ghost small" disabled={busy} onClick={() => run(async () => { await api(`/api/dictation/${dr.id}/discard`, 'POST', {}); await drafts.reload(); })}>Supprimer</button>
          </div>
        </div>
      ))}
    </Card>
  );
}

/* ---------------- EIGS on the stay ---------------- */

export function EigsCard({ me, data }: { me: Me; data: any }) {
  const e = data.encounter;
  const meta = useApi<any>(can(me, 'eigs.draft') ? '/api/eigs/meta' : null);
  const list = useApi<any[]>(can(me, 'eigs.draft') && data.clinicalAccess ? `/api/encounters/${e.id}/eigs` : null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ nature: '', consequence: '', occurredAt: '', immediateMeasures: '' });
  const { busy, run } = useBusy();
  if (!can(me, 'eigs.draft') || !data.clinicalAccess || !meta.data) return null;
  return (
    <Card title="Événement indésirable grave" icon="alert" actions={<button className="btn ghost small" onClick={() => setOpen(true)}>Déclarer</button>}>
      {list.data?.length ? list.data.map((x) => <EigsItem key={x.id} me={me} x={x} onChange={() => void list.reload()} />) : <p className="small muted">Le brouillon de déclaration se construit depuis la chronologie du dossier ; la déclaration reste un acte humain, validé par un médecin senior et la qualité.</p>}
      {open && (
        <Modal title="Déclarer un EIGS (partie 1)" onClose={() => setOpen(false)}>
          <div className="form">
            <Field label="Nature"><select value={f.nature} onChange={(x) => setF({ ...f, nature: x.target.value })}><option value="">Choisir…</option>{Object.entries(meta.data.natures as Record<string, string>).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Conséquence"><select value={f.consequence} onChange={(x) => setF({ ...f, consequence: x.target.value })}><option value="">Choisir…</option>{Object.entries(meta.data.consequences as Record<string, string>).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Survenue"><input type="datetime-local" value={f.occurredAt} onChange={(x) => setF({ ...f, occurredAt: x.target.value })} /></Field>
            <Field label="Mesures immédiates" wide><textarea rows={2} value={f.immediateMeasures} onChange={(x) => setF({ ...f, immediateMeasures: x.target.value })} /></Field>
          </div>
          <button className="btn primary block" style={{ marginTop: 12 }} disabled={busy || !f.nature || !f.consequence || !f.occurredAt} onClick={() => run(async () => { await api(`/api/encounters/${e.id}/eigs`, 'POST', { ...f, occurredAt: new Date(f.occurredAt).toISOString() }); toast('Brouillon préparé depuis la chronologie : à valider'); setOpen(false); await list.reload(); })}>Préparer le brouillon</button>
        </Modal>
      )}
    </Card>
  );
}

const EIGS_STATUS: Record<string, [string, string]> = { brouillon: ['Brouillon', 'warn'], partie1_envoyee: ['Partie 1 transmise', 'info'], partie2_envoyee: ['Partie 2 transmise', 'ok'] };

function EigsItem({ me, x, onChange }: { me: Me; x: any; onChange: () => void }) {
  const [show, setShow] = useState(false);
  const [narr, setNarr] = useState(x.narrative);
  const [p2, setP2] = useState({ analysis: '', actions: '' });
  const { busy, run } = useBusy();
  const [l, t] = EIGS_STATUS[x.status];
  const canValidate = x.status === 'brouillon' && ((me.role === 'medecin' && !x.clinician) || (me.role === 'qualite' && !x.quality));
  return (
    <div className="task" style={{ flexWrap: 'wrap' }}>
      <div className="body" style={{ minWidth: 240 }}>
        <div className="row" style={{ gap: 6 }}><span className="t">{x.natureLabel} — {x.consequenceLabel}</span><span className={`badge ${t}`}>{l}</span></div>
        <div className="detail">Survenu le {fmtDateTime(x.occurredAt)} · {x.context.unit} · {x.context.sex === 'F' ? 'patiente' : 'patient'} de {x.context.age} ans (déclaration anonymisée)</div>
        <div className="row" style={{ gap: 6, marginTop: 4 }}>
          <span className={`badge ${x.clinician ? 'ok' : ''}`}>médecin {x.clinician ? `✓ ${x.clinician.by}` : 'à valider'}</span>
          <span className={`badge ${x.quality ? 'ok' : ''}`}>qualité {x.quality ? `✓ ${x.quality.by}` : 'à valider'}</span>
          {x.part2Due && !x.part2At && <span className="badge warn">partie 2 avant le {fmtDate(x.part2Due)}</span>}
        </div>
        <button className="btn ghost small" style={{ marginTop: 6 }} onClick={() => setShow(!show)}>{show ? 'Masquer' : 'Voir'} le récit et la chronologie</button>
        {show && (
          <div style={{ marginTop: 8 }}>
            {x.status === 'brouillon' ? <textarea rows={5} value={narr} onChange={(ev) => setNarr(ev.target.value)} /> : <p className="small">{x.narrative}</p>}
            <div className="xs muted">Récit : {x.narrativeBy}</div>
            {x.status === 'brouillon' && narr !== x.narrative && <button className="btn small" disabled={busy} onClick={() => run(async () => { await api(`/api/eigs/${x.id}`, 'PATCH', { narrative: narr }); toast('Récit modifié : validations à renouveler'); onChange(); })}>Enregistrer le récit</button>}
            <ul className="small" style={{ margin: '8px 0 0 16px', padding: 0 }}>{x.timeline.map((ev: any, i: number) => <li key={i}>{fmtDateTime(ev.at)} — {ev.what} <span className="muted">({ev.who})</span></li>)}</ul>
            {x.accesses.length > 0 && <div className="xs muted" style={{ marginTop: 6 }}>Accès au dossier par rôle : {x.accesses.map((a: any) => `${a.role} ${a.n}`).join(', ')}</div>}
            {x.status === 'partie1_envoyee' && me.role === 'qualite' && (
              <div className="form" style={{ marginTop: 10 }}>
                <Field label="Analyse approfondie (causes)" wide><textarea rows={3} value={p2.analysis} onChange={(ev) => setP2({ ...p2, analysis: ev.target.value })} /></Field>
                <Field label="Plan d'actions" wide><textarea rows={2} value={p2.actions} onChange={(ev) => setP2({ ...p2, actions: ev.target.value })} /></Field>
                <button className="btn primary small" disabled={busy} onClick={() => run(async () => { await api(`/api/eigs/${x.id}/part2`, 'POST', p2); toast('Partie 2 transmise à l\'ARS'); onChange(); })}>Transmettre la partie 2</button>
              </div>
            )}
          </div>
        )}
      </div>
      {canValidate && <button className="btn primary small" disabled={busy} onClick={() => run(async () => { const r = await api<any>(`/api/eigs/${x.id}/validate`, 'POST', {}); toast(r.status === 'partie1_envoyee' ? 'Partie 1 transmise à l\'ARS' : 'Validé : en attente de la seconde validation'); onChange(); })}>Valider</button>}
    </div>
  );
}

export function EigsList({ me }: { me: Me }) {
  const d = useApi<any[]>('/api/eigs');
  return (
    <Card title="Événements indésirables graves (EIGS)" icon="alert">
      {!d.data ? <Spinner /> : d.data.length ? d.data.map((x) => <EigsItem key={x.id} me={me} x={x} onChange={() => void d.reload()} />) : <Empty icon="check">Aucune déclaration en cours.</Empty>}
    </Card>
  );
}

/* ---------------- Radiology worklist ---------------- */

export function ImageriePage({ me }: { me: Me }) {
  const d = useApi<any[]>('/api/imaging');
  const [open, setOpen] = useState<any>(null);
  return (
    <>
      <PageHeader title="Imagerie — demandes à traiter" sub="Demandes structurées avec leur contexte (créatinine, allergies, grossesse, anticoagulant) repris du dossier. Le radiologue décide ; la téléradiologie reçoit la même demande, sans ressaisie." />
      <Card flush>
        <RTable rows={d.data ?? []} rowKey={(r: any) => r.id} onRow={(r: any) => setOpen(r)} empty="Aucune demande."
          cols={[
            { label: 'Patient', primary: true, render: (r: any) => <div><b>{r.patientName}</b><div className="xs muted">{r.unit} · demandé par {r.requestedByName} {since(r.requestedAt)}</div></div> },
            { label: 'Examen', render: (r: any) => <span className="small">{r.modality} — {r.situationLabel}</span> },
            { label: 'Délai', render: (r: any) => <span className={`badge ${r.urgency === 'urgente' ? 'danger' : ''}`}>{r.urgencyLabel}</span> },
            { label: 'Statut', render: (r: any) => <span className={`badge ${IMG_TONE[r.status]}`}>{r.statusLabel}</span> },
            { label: 'Alertes', render: (r: any) => r.warnings.length ? <span className="badge warn">{r.warnings.length}</span> : '' },
          ]} />
      </Card>
      {open && <ImagingDecision r={open} me={me} onClose={() => setOpen(null)} onDone={() => { setOpen(null); void d.reload(); }} />}
    </>
  );
}

function ImagingDecision({ r, onClose, onDone }: { r: any; me: Me; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ protocol: r.modality === 'TDM' ? (r.situation === 'tc' || r.situation === 'colique' ? 'TDM sans injection' : 'TDM avec injection') : '', note: '', telerad: r.suggestedTelerad, report: '', conclusion: '' });
  const { busy, run } = useBusy();
  const post = (path: string, body: unknown, msg: string) => run(async () => { await api(`/api/imaging/${r.id}/${path}`, 'POST', body); toast(msg); onDone(); });
  return (
    <Modal title={`${r.modality} — ${r.patientName}`} onClose={onClose}>
      <dl className="kv">
        <dt>Situation</dt><dd>{r.situationLabel}</dd><dt>Question</dt><dd>{r.question}</dd>
        <dt>Créatinine</dt><dd>{r.context.creatinine ? `${r.context.creatinine.value} (${fmtDate(r.context.creatinine.at)})` : <span className="badge warn">absente</span>}</dd>
        <dt>Allergies</dt><dd>{r.context.allergies.join(', ') || 'aucune connue'}</dd>
        <dt>Grossesse</dt><dd>{r.pregnancy === 'non_applicable' ? 'non applicable' : r.pregnancy}</dd>
        <dt>Anticoagulant</dt><dd>{r.context.anticoagulant ?? '—'}</dd>
      </dl>
      {r.warnings.map((w: string) => <div key={w} className="alert warn"><Icon name="alert" size={16} /><div className="small">{w}</div></div>)}
      {r.status === 'demandee' && (
        <>
          <div className="form" style={{ marginTop: 10 }}>
            <Field label="Protocole" wide><input value={f.protocol} onChange={(x) => setF({ ...f, protocol: x.target.value })} /></Field>
            <label className="check wide"><input type="checkbox" checked={f.telerad} onChange={(x) => setF({ ...f, telerad: x.target.checked })} />Interprétation par téléradiologie (demande transmise une seule fois)</label>
            <Field label="Message au demandeur (obligatoire en cas de refus ou d'alternative)" wide><input value={f.note} onChange={(x) => setF({ ...f, note: x.target.value })} /></Field>
          </div>
          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            <button className="btn primary" disabled={busy} onClick={() => post('decide', { accept: true, protocol: f.protocol, telerad: f.telerad, note: f.note }, 'Demande validée')}>Valider</button>
            <button className="btn ghost" disabled={busy} onClick={() => post('decide', { accept: false, note: f.note }, 'Demande réorientée : le demandeur est prévenu')}>Refuser / proposer une alternative</button>
          </div>
        </>
      )}
      {['validee', 'realisee'].includes(r.status) && (
        <div className="form" style={{ marginTop: 10 }}>
          <Field label="Compte rendu" wide><textarea rows={4} value={f.report} onChange={(x) => setF({ ...f, report: x.target.value })} /></Field>
          <Field label="Conclusion" wide><input value={f.conclusion} onChange={(x) => setF({ ...f, conclusion: x.target.value })} /></Field>
          <button className="btn primary wide" disabled={busy || !f.conclusion.trim()} onClick={() => post('report', { report: f.report, conclusion: f.conclusion }, 'Compte rendu versé au dossier, demandeur prévenu')}>Signer le compte rendu</button>
        </div>
      )}
    </Modal>
  );
}

/* ---------------- Pharmacy worklist ---------------- */

export function PharmaciePage() {
  const d = useApi<any[]>('/api/reconciliation/worklist');
  return (
    <>
      <PageHeader title="Conciliations médicamenteuses" sub="Patients prioritaires (65 ans et plus) en premier. Ouvrir une conciliation charge le DMP, le dossier pharmaceutique et les séjours précédents : vous confirmez au lieu de collecter." />
      <Card flush>
        <RTable rows={d.data ?? []} rowKey={(r: any) => r.encounterId} onRow={(r: any) => go(`/sejours/${r.encounterId}?tab=medicaments`)} empty="Aucun patient."
          cols={[
            { label: 'Patient', primary: true, render: (r: any) => <div><b>{r.patientName}</b><div className="xs muted">{r.age} ans · {r.unit}</div></div> },
            { label: 'Priorité', render: (r: any) => r.priority ? <span className="badge warn">≥ 65 ans</span> : '' },
            { label: 'DMP / DP', render: (r: any) => <span className={`badge ${r.insQualified ? 'ok' : ''}`}>{r.insQualified ? 'consultables' : 'INS non qualifiée'}</span> },
            { label: 'Entrée', render: (r: any) => <span className={`badge ${r.entry === 'validee' ? 'ok' : r.entry ? 'info' : 'danger'}`}>{r.entry ?? 'à faire'}</span> },
            { label: 'Sortie', render: (r: any) => <span className="badge">{r.exit ?? '—'}</span> },
          ]} />
      </Card>
    </>
  );
}

/* ---------------- Rosters ---------------- */

const CODE_COLOR: Record<string, string> = { J: '#0e7490', M: '#0f766e', S: '#4f46e5', N: '#1e293b', JM: '#0369a1', F: '#7c3aed', R: '#e2e8f0', CA: '#fde68a', AM: '#fecaca' };

export function PlanningPage() {
  const [from, setFrom] = useState<string | null>(null);
  const d = useApi<any>(`/api/roster${from ? `?from=${from}` : ''}`, [from]);
  const [absence, setAbsence] = useState<{ staffId: string; name: string; day: string } | null>(null);
  const { busy, run } = useBusy();
  if (!d.data) return <Spinner />;
  const x = d.data;
  const open = x.requests.filter((r: any) => r.status === 'ouverte');
  return (
    <>
      <PageHeader title={`Planning — ${x.unit}`} sub={`Règles vérifiées à chaque affectation : ${x.rules.maxShiftH} h maximum par poste, ${x.rules.dailyRestH} h de repos quotidien, ${x.rules.weeklyRestH} h de repos hebdomadaire, ${x.rules.max7DaysH} h par semaine (décret 2002-9). Touchez un poste pour déclarer une absence.`}
        actions={<div className="row" style={{ gap: 6 }}><button className="btn ghost small" onClick={() => setFrom(addDays(x.from, -7))}><Icon name="chevronLeft" size={16} /></button><button className="btn ghost small" onClick={() => setFrom(addDays(x.from, 7))}><Icon name="chevronRight" size={16} /></button></div>} />
      {open.map((r: any) => <Replacement key={r.id} r={r} onChange={() => void d.reload()} />)}
      <Card flush>
        <div className="table-wrap">
          <table className="grid-table roster">
            <thead><tr><th>Agent</th>{x.days.map((dd: string) => <th key={dd} className={dd === todayISO() ? 'today' : ''}>{frDay(dd)}</th>)}<th>7 derniers jours<br /><span className="xs muted">planifié / badgé</span></th></tr></thead>
            <tbody>{x.staff.map((s: any) => (
              <tr key={s.id}>
                <td><b className="small">{s.name}</b><div className="xs muted">{s.grade}{s.quota < 1 ? ` · ${Math.round(s.quota * 100)} %` : ''}{s.violations.length ? <span className="badge danger" title={s.violations.join('\n')} style={{ marginLeft: 4 }}>{s.violations.length} règle(s)</span> : ''}</div></td>
                {x.days.map((dd: string) => {
                  const c = s.shifts[dd] ?? '';
                  const work = x.codes[c]?.work;
                  return <td key={dd} className={dd === todayISO() ? 'today' : ''}><button className="shift" title={x.codes[c]?.label ?? ''} style={{ background: CODE_COLOR[c] ?? '#f1f5f9', color: work ? '#fff' : '#334155' }} disabled={!work || dd < todayISO()} onClick={() => setAbsence({ staffId: s.id, name: s.name, day: dd })}>{c}</button></td>;
                })}
                <td className="small">{s.pastPlanned} h / <b className={s.pastWorked > s.pastPlanned + 1 ? 'txt-danger' : ''}>{s.pastWorked} h</b></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
      {x.staff.some((s: any) => s.violations.length) && (
        <Card title="Règles non respectées" icon="alert">{x.staff.filter((s: any) => s.violations.length).map((s: any) => <ListItem key={s.id} icon="alert" title={s.name} sub={s.violations.join(' · ')} />)}</Card>
      )}
      <Card title="Temps médical (demi-journées, semaine affichée)" icon="stethoscope">
        {x.medical.map((m: any) => <ListItem key={m.name} icon="user" title={m.name} sub={`${m.halfDays} demi-journées pour une obligation de ${m.obligation}`} meta={m.tta ? <span className="badge warn">{m.tta} en temps de travail additionnel</span> : <span className="badge ok">dans l'obligation</span>} />)}
      </Card>
      {x.requests.filter((r: any) => r.status !== 'ouverte').length > 0 && (
        <Card title="Remplacements pourvus" icon="check">{x.requests.filter((r: any) => r.status !== 'ouverte').map((r: any) => <ListItem key={r.id} icon="users" title={`${r.day} — ${r.codeLabel}`} sub={`Absent : ${r.absent} · pourvu par ${r.filledBy} (${r.stepLabel}) en ${r.minutesToFill} min`} />)}</Card>
      )}
      {absence && (
        <Modal title={`Absence de ${absence.name}`} onClose={() => setAbsence(null)}>
          <p className="small">Le {fmtDate(absence.day)}. La cascade de remplacement démarre : pool, rappel sur repos, heures complémentaires, contrat court, intérim. Seules les personnes pour qui l'affectation respecte les règles sont sollicitées, toutes en même temps par notification.</p>
          <div className="row" style={{ gap: 8 }}>
            {[['maladie', 'Arrêt maladie'], ['enfant', 'Enfant malade'], ['conge', 'Congé imprévu']].map(([k, l]) => <button key={k} className="btn soft" disabled={busy} onClick={() => run(async () => { await api('/api/roster/absence', 'POST', { staffId: absence.staffId, day: absence.day, reason: k }); toast('Remplacement lancé'); setAbsence(null); await d.reload(); })}>{l}</button>)}
          </div>
        </Modal>
      )}
    </>
  );
}

function Replacement({ r, onChange }: { r: any; onChange: () => void }) {
  const { busy, run } = useBusy();
  const cur = r.history.at(-1);
  const answered = new Set(cur.responses.map((x: any) => x.id));
  return (
    <Card title={`Remplacement à pourvoir — ${fmtDate(r.day)}, ${r.codeLabel}`} icon="users" actions={<span className="badge warn">{r.stepLabel}</span>}>
      <p className="small muted">Absent(e) : {r.absent} ({r.reason}). Étapes : {r.history.map((h: any) => `${h.step} (${h.candidates.length})`).join(' → ')}.</p>
      {cur.candidates.map((c: any) => (
        <div key={c.id} className="task" style={{ alignItems: 'center' }}>
          <span className="li-ic" style={{ width: 34, height: 34 }}><Icon name="user" size={16} /></span>
          <div className="body"><div className="t small">{c.name}</div><div className="xs muted">Notifié(e) : affectation conforme aux règles</div></div>
          {answered.has(c.id) ? <span className="badge">{cur.responses.find((x: any) => x.id === c.id).answer}</span> : (
            <div className="row" style={{ gap: 6 }}>
              <button className="btn primary small" disabled={busy} onClick={() => run(async () => { await api(`/api/roster/replacements/${r.id}/respond`, 'POST', { staffId: c.id, answer: 'accepte' }); toast(`Pourvu par ${c.name}`); onChange(); })}>Démo : accepte</button>
              <button className="btn ghost small" disabled={busy} onClick={() => run(async () => { await api(`/api/roster/replacements/${r.id}/respond`, 'POST', { staffId: c.id, answer: 'refuse' }); onChange(); })}>refuse</button>
            </div>
          )}
        </div>
      ))}
      <button className="btn small" style={{ marginTop: 8 }} disabled={busy || r.step === 'interim'} onClick={() => run(async () => { const x = await api<any>(`/api/roster/replacements/${r.id}/next`, 'POST', {}); toast(`Étape suivante : ${x.step}`); onChange(); })}>Personne n'accepte : étape suivante</button>
    </Card>
  );
}

/* ---------------- RCP ---------------- */

const RCP_STATUS: Record<string, [string, string]> = { brouillon: ['Fiche en préparation', 'warn'], inscrite: ['Inscrite', 'info'], discutee: ['Discutée', 'ok'] };

export function RcpPage({ me }: { me: Me }) {
  const d = useApi<any>('/api/rcp');
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <PageHeader title="Réunions de concertation pluridisciplinaire" sub={`Fiche pré-remplie depuis le dossier, contrôle de complétude avant inscription, une seule saisie de la décision pour le compte rendu, le PPS et le courrier au médecin traitant. Prochaine RCP : ${d.data ? fmtDate(d.data.nextMeeting) : '…'}.`} />
      <Card flush>
        {!d.data ? <Spinner /> : d.data.files.length ? <div className="list">{d.data.files.map((f: any) => {
          const [l, t] = RCP_STATUS[f.status];
          return <ListItem key={f.id} icon="ribbon" title={`${f.patientName} — ${f.specialtyLabel}`} sub={f.status === 'brouillon' ? (f.missing.length ? `Manque : ${f.missing.join(', ')}` : 'Complète : prête à inscrire') : f.meetingDay ? `RCP du ${fmtDate(f.meetingDay)}` : ''} meta={<span className={`badge ${t}`}>{l}</span>} onClick={() => setOpen(f.id)} />;
        })}</div> : <Empty icon="ribbon">Aucune fiche.</Empty>}
      </Card>
      {open && d.data && <RcpModal id={open} me={me} meta={d.data} onClose={() => setOpen(null)} onChange={() => void d.reload()} />}
    </>
  );
}

function RcpModal({ id, me, meta, onClose, onChange }: { id: string; me: Me; meta: any; onClose: () => void; onChange: () => void }) {
  const d = useApi<any>(`/api/rcp/${id}`);
  const [patch, setPatch] = useState<Record<string, string>>({});
  const [dec, setDec] = useState({ proposal: '', type: 'standard', trialProposed: false, nextStep: '', participants: '' });
  const { busy, run } = useBusy();
  if (!d.data) return <Modal title="Fiche RCP" onClose={onClose}><Spinner /></Modal>;
  const f = d.data;
  const val = (k: string) => patch[k] ?? f.data[k] ?? '';
  const save = async () => { if (Object.keys(patch).length) await api(`/api/rcp/${id}`, 'PATCH', patch); };
  return (
    <Modal title={`${f.patientName} — ${f.specialtyLabel}`} onClose={onClose}>
      {f.status === 'brouillon' && (
        <>
          {f.missing.length > 0 && <div className="alert warn"><Icon name="alert" size={18} /><div className="small">Fiche incomplète : elle ne pourra pas être inscrite (évite les reports en séance). Manque : {f.missing.join(', ')}.</div></div>}
          <div className="form">
            {Object.entries(meta.required as Record<string, string>).map(([k, l]) => <Field key={k} label={l} wide={['histology', 'history', 'question', 'imaging'].includes(k)}>{['histology', 'history', 'question', 'imaging'].includes(k) ? <textarea rows={2} value={val(k)} onChange={(x) => setPatch({ ...patch, [k]: x.target.value })} /> : <input value={val(k)} onChange={(x) => setPatch({ ...patch, [k]: x.target.value })} />}</Field>)}
            <Field label="Essai clinique envisagé" wide><input value={val('trial')} onChange={(x) => setPatch({ ...patch, trial: x.target.value })} /></Field>
          </div>
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            <button className="btn" disabled={busy} onClick={() => run(async () => { await save(); setPatch({}); toast('Fiche enregistrée'); await d.reload(); onChange(); })}>Enregistrer</button>
            <button className="btn primary" disabled={busy} onClick={() => run(async () => { await save(); await api(`/api/rcp/${id}/register`, 'POST', {}); toast('Inscrite à la prochaine RCP et transmise au DCC'); onChange(); onClose(); })}>Inscrire à la RCP</button>
          </div>
        </>
      )}
      {f.status !== 'brouillon' && <dl className="kv"><dt>CIM-10</dt><dd>{f.data.icd10}</dd><dt>TNM</dt><dd>{f.data.tnm}</dd><dt>Histologie</dt><dd>{f.data.histology}</dd><dt>Question</dt><dd>{f.data.question}</dd></dl>}
      {f.status === 'inscrite' && can(me, 'rcp.write') && (
        <>
          <h3 className="small" style={{ margin: '14px 0 8px' }}>Proposition de la RCP du {fmtDate(f.meetingDay)} (une seule saisie)</h3>
          <div className="form">
            <Field label="Proposition thérapeutique" wide><textarea rows={3} value={dec.proposal} onChange={(x) => setDec({ ...dec, proposal: x.target.value })} /></Field>
            <Field label="Type"><select value={dec.type} onChange={(x) => setDec({ ...dec, type: x.target.value })}><option value="standard">Référentiel (standard)</option><option value="hors_referentiel">Hors référentiel (motivé)</option></select></Field>
            <label className="check"><input type="checkbox" checked={dec.trialProposed} onChange={(x) => setDec({ ...dec, trialProposed: x.target.checked })} />Essai clinique proposé</label>
            <Field label="Prochaine étape" wide><input value={dec.nextStep} onChange={(x) => setDec({ ...dec, nextStep: x.target.value })} /></Field>
            <Field label="Spécialités présentes (séparées par des virgules)" wide><input value={dec.participants} onChange={(x) => setDec({ ...dec, participants: x.target.value })} /></Field>
          </div>
          <button className="btn primary block" style={{ marginTop: 12 }} disabled={busy} onClick={() => run(async () => { await api(`/api/rcp/${id}/decide`, 'POST', dec); toast('Compte rendu, PPS et courrier au médecin traitant générés'); onChange(); await d.reload(); })}>Enregistrer la proposition</button>
        </>
      )}
      {f.status === 'discutee' && (
        <>
          <div className="alert ok"><Icon name="check" size={18} /><div className="small"><b>{f.data.decision.proposal}</b><br />Prochaine étape : {f.data.decision.nextStep}{f.sentAt ? ` · compte rendu envoyé au médecin traitant le ${fmtDate(f.sentAt)}` : ''}</div></div>
          <div className="row" style={{ gap: 8 }}>
            {f.reportDoc && <a className="btn ghost small" href={`#/documents/${f.reportDoc}`}>Compte rendu de RCP</a>}
            {f.ppsDoc && <a className="btn ghost small" href={`#/documents/${f.ppsDoc}`}>PPS (à remettre)</a>}
          </div>
        </>
      )}
    </Modal>
  );
}

/* ---------------- Maternity ---------------- */

export function MaternitePage({ me }: { me: Me }) {
  const d = useApi<any>('/api/births');
  const [declare, setDeclare] = useState<any>(null);
  const { busy, run } = useBusy();
  if (!d.data) return <Spinner />;
  return (
    <>
      <PageHeader title="Maternité — naissances" sub="Une naissance saisie une fois : identité de l'enfant, certificat d'accouchement, CS8 (volet naissance), carte de dépistage et données PMSI de la mère et de l'enfant, avec leurs échéances." />
      <Card title="Mères hospitalisées" icon="users">
        {d.data.mothers.map((m: any) => <ListItem key={m.encounterId} avatar={m.name} title={m.name} sub={`Admise ${fmtDateTime(m.arrivalAt)} · ${m.births} naissance(s) déclarée(s)`} meta={can(me, 'birth.declare') ? <button className="btn primary small" onClick={() => setDeclare(m)}><Icon name="baby" size={15} />Déclarer</button> : null} />)}
      </Card>
      {d.data.births.map((b: any) => (
        <Card key={b.id} title={`${b.childName} — né(e) le ${fmtDateTime(b.bornAt)}`} icon="baby" actions={<span className="badge">{b.ageH} h de vie</span>}>
          <p className="small">{b.sex === 'F' ? 'Fille' : 'Garçon'}, {b.weightG} g, {b.termWeeks} SA + {b.termDays} j, {d.data.delivery[b.delivery].toLowerCase()}, Apgar {b.apgar1}/{b.apgar5}. Mère : {b.motherName}.</p>
          <div className="row" style={{ gap: 6 }}>
            <span className="badge info">déclaration à l'état civil avant le {fmtDate(b.declarationDue)}</span>
            <span className={`badge ${b.screening.doneAt ? 'ok' : b.ageH >= 48 ? 'warn' : ''}`}>dépistage {b.screening.doneAt ? `fait ${fmtDateTime(b.screening.doneAt)}` : `à partir du ${fmtDateTime(b.screening.from)}, avant le ${fmtDateTime(b.screening.ideallyBefore)}`}</span>
            <span className="badge accent">{b.fieldsReused} champs non ressaisis</span>
          </div>
          <div className="list" style={{ marginTop: 8 }}>{b.documents.map((x: any) => <ListItem key={x.id} icon="file" title={x.title} href={`#/documents/${x.id}`} />)}</div>
          <p className="xs muted">PMSI : mère {b.pmsi.mere.modeAccouchement}, {b.pmsi.mere.ageGestationnel} SA · enfant {b.pmsi.enfant.poidsNaissance} g, {b.pmsi.enfant.ageGestationnel} SA (pour le codage du DIM).</p>
          {!b.screening.doneAt && can(me, 'birth.declare') && <button className="btn soft small" disabled={busy || b.ageH < 48} onClick={() => run(async () => { await api(`/api/births/${b.id}/screening`, 'POST', {}); toast('Prélèvement enregistré, carte envoyée au centre régional'); await d.reload(); })}>{b.ageH < 48 ? `Dépistage possible dans ${48 - b.ageH} h` : 'Prélèvement de dépistage réalisé'}</button>}
        </Card>
      ))}
      {declare && <BirthModal mother={declare} delivery={d.data.delivery} onClose={() => setDeclare(null)} onDone={() => { setDeclare(null); void d.reload(); }} />}
    </>
  );
}

function BirthModal({ mother, delivery, onClose, onDone }: { mother: any; delivery: Record<string, string>; onClose: () => void; onDone: () => void }) {
  const local = (dd: Date) => new Date(dd.getTime() - dd.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const [f, setF] = useState({ bornAt: local(new Date()), sex: '', weightG: '', lengthCm: '', headCm: '', termWeeks: '', termDays: '0', delivery: 'voie_basse', apgar1: '', apgar5: '', childBirthName: mother.name.split(' ')[0], childGivenNames: '', rank: '1' });
  const { busy, run } = useBusy();
  const set = (k: string) => (x: { target: { value: string } }) => setF({ ...f, [k]: x.target.value });
  return (
    <Modal title={`Naissance — ${mother.name}`} onClose={onClose}>
      <div className="form">
        <Field label="Date et heure"><input type="datetime-local" value={f.bornAt} onChange={set('bornAt')} /></Field>
        <Field label="Sexe"><select value={f.sex} onChange={set('sex')}><option value="">—</option><option value="F">Féminin</option><option value="M">Masculin</option></select></Field>
        <Field label="Nom déclaré"><input value={f.childBirthName} onChange={set('childBirthName')} /></Field>
        <Field label="Prénom(s)"><input value={f.childGivenNames} onChange={set('childGivenNames')} /></Field>
        <Field label="Poids (g)"><input inputMode="numeric" value={f.weightG} onChange={set('weightG')} /></Field>
        <Field label="Taille (cm)"><input inputMode="numeric" value={f.lengthCm} onChange={set('lengthCm')} /></Field>
        <Field label="Périmètre crânien (cm)"><input inputMode="numeric" value={f.headCm} onChange={set('headCm')} /></Field>
        <Field label="Terme (SA)"><input inputMode="numeric" value={f.termWeeks} onChange={set('termWeeks')} /></Field>
        <Field label="+ jours"><input inputMode="numeric" value={f.termDays} onChange={set('termDays')} /></Field>
        <Field label="Accouchement"><select value={f.delivery} onChange={set('delivery')}>{Object.entries(delivery).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Apgar 1 min"><input inputMode="numeric" value={f.apgar1} onChange={set('apgar1')} /></Field>
        <Field label="Apgar 5 min"><input inputMode="numeric" value={f.apgar5} onChange={set('apgar5')} /></Field>
      </div>
      <button className="btn primary block" style={{ marginTop: 12 }} disabled={busy} onClick={() => run(async () => {
        await api('/api/births', 'POST', { encounterId: mother.encounterId, ...f, bornAt: new Date(f.bornAt).toISOString(), weightG: Number(f.weightG), lengthCm: Number(f.lengthCm), headCm: Number(f.headCm), termWeeks: Number(f.termWeeks), termDays: Number(f.termDays), apgar1: Number(f.apgar1), apgar5: Number(f.apgar5), rank: Number(f.rank) });
        toast('Naissance déclarée : identité de l\'enfant, certificats et échéances créés'); onDone();
      })}><Icon name="baby" size={18} />Déclarer la naissance</button>
    </Modal>
  );
}

export { Stat };
