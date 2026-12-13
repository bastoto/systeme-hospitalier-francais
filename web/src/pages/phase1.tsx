import { useState } from 'react';
import { api, Card, Empty, Field, fmtDate, fmtDateTime, fmtTime, go, Icon, ListItem, Modal, PageHeader, since, Spinner, toast, Tri, useApi, useBusy } from '../ui.tsx';
import { can, type Me } from '../App.tsx';

/* Phase 1: ED ownership and clocks, specialist opinions, bed requests and forecast,
   forecast discharge date, psychiatry legal deadlines. */

/** "dans 12 min" / "en retard de 1 h 05" from an ISO deadline. */
function left(iso: string | null | undefined) {
  if (!iso) return '—';
  const m = Math.round((Date.parse(iso) - Date.now()) / 60000);
  const abs = Math.abs(m);
  const txt = abs < 60 ? `${abs} min` : abs < 48 * 60 ? `${Math.floor(abs / 60)} h ${String(abs % 60).padStart(2, '0')}` : `${Math.round(abs / 1440)} j`;
  return m >= 0 ? `dans ${txt}` : `retard ${txt}`;
}
const isLate = (iso?: string | null) => Boolean(iso && Date.parse(iso) < Date.now());
const todayISO = () => new Date().toISOString().slice(0, 10);

/* ---------------- Unit board extras ---------------- */

export function BoardExtras({ e }: { e: any }) {
  const t = e.tracking, f = e.forecast, br = e.bedRequest;
  return (
    <>
      {t?.doctor && <span className="badge" title="Médecin référent"><Icon name="user" size={13} />{t.doctor.name.split(' ').slice(-1)[0]}</span>}
      {t && !t.firstMedicalAt && t.firstContactDue && <span className={`badge ${t.firstContactLate ? 'danger' : 'warn'}`} title="Premier contact médical"><Icon name="timer" size={13} />médecin {left(t.firstContactDue)}</span>}
      {t?.nextReevalDue && <span className={`badge ${t.reevalLate ? 'danger' : ''}`} title="Prochaine réévaluation infirmière"><Icon name="refresh" size={13} />rééval. {left(t.nextReevalDue)}</span>}
      {br && ['en_attente', 'lit_propose'].includes(br.status) && <span className={`badge ${br.status === 'lit_propose' ? 'ok' : 'info'}`}><Icon name="send" size={13} />{br.status === 'lit_propose' ? `lit proposé ${br.bedLabel ?? ''}` : `demande ${br.unit}`} · {Math.floor(br.waitedMin / 60)} h {String(br.waitedMin % 60).padStart(2, '0')}</span>}
      {f?.forecastDate && <span className={`badge ${f.late ? 'danger' : ''}`} title="Date de sortie prévisionnelle"><Icon name="calendar" size={13} />sortie {fmtDate(f.forecastDate).slice(0, 5)}</span>}
      {f?.fitAt && <span className={`badge ${f.needsReason ? 'danger' : 'warn'}`} title={f.delayLabel ?? 'Médicalement sortant, motif à renseigner'}>sortant · {f.avoidableDays} j{f.needsReason ? ' · motif ?' : ''}</span>}
    </>
  );
}

/* ---------------- ED: owner and clocks (encounter page) ---------------- */

export function EdCard({ me, data, onDone }: { me: Me; data: any; onDone: () => void }) {
  const t = data.tracking;
  const [reeval, setReeval] = useState(false);
  const [f, setF] = useState({ TA: '', FC: '', SpO2: '', pain: '', note: '' });
  const { busy, run } = useBusy();
  if (!t || !t.level || data.encounter.status === 'sorti') return null;
  const writer = can(me, 'clinical.write');
  const mine = me.role === 'medecin' ? t.doctor?.id === me.id : t.nurse?.id === me.id;
  const post = (path: string, body: unknown, msg: string) => run(async () => { await api(`/api/ed/${data.encounter.id}/${path}`, 'POST', body); toast(msg); onDone(); });
  const saveReeval = () => run(async () => {
    const vitals = Object.fromEntries(Object.entries({ TA: f.TA, FC: f.FC, SpO2: f.SpO2, EVA: f.pain }).filter(([, v]) => v));
    await api(`/api/ed/${data.encounter.id}/reevaluation`, 'POST', { vitals, note: f.note });
    toast('Réévaluation enregistrée'); setReeval(false); setF({ TA: '', FC: '', SpO2: '', pain: '', note: '' }); onDone();
  });
  return (
    <Card title="Suivi aux urgences" icon="timer">
      <div className="ownergrid">
        <div><span className="xs muted">Médecin référent</span><b>{t.doctor?.name ?? <span className="badge danger">aucun</span>}</b></div>
        <div><span className="xs muted">IDE référent(e)</span><b>{t.nurse?.name ?? <span className="badge danger">aucun</span>}</b></div>
        <div><span className="xs muted">Premier contact médical</span>{t.firstMedicalAt ? <b>{fmtTime(t.firstMedicalAt)}</b> : <b className={t.firstContactLate ? 'txt-danger' : ''}>{left(t.firstContactDue)}</b>}</div>
        <div><span className="xs muted">Prochaine réévaluation</span><b className={t.reevalLate ? 'txt-danger' : ''}>{left(t.nextReevalDue)}</b></div>
      </div>
      {(t.firstContactLate || t.reevalLate) && <div className="alert danger"><Icon name="alert" size={18} /><div>Délai du protocole dépassé : une tâche d'escalade a été créée pour l'équipe.</div></div>}
      <p className="xs muted">Tri {t.level} par l'IOA à {fmtTime(t.triagedAt)}. Délais cibles fixés par le protocole de service ; aucun niveau proposé par la machine.</p>
      {writer && (
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          {!mine && <button className="btn soft small" disabled={busy} onClick={() => post('take', {}, 'Vous êtes référent(e) de ce patient')}><Icon name="user" size={16} />Je prends en charge</button>}
          {me.role === 'medecin' && !t.firstMedicalAt && <button className="btn primary small" disabled={busy} onClick={() => post('seen', {}, 'Premier contact médical horodaté')}><Icon name="check" size={16} />Patient vu</button>}
          <button className="btn small" disabled={busy} onClick={() => setReeval(true)}><Icon name="refresh" size={16} />Réévaluer</button>
        </div>
      )}
      {t.reevaluations?.length > 0 && <div className="xs muted" style={{ marginTop: 10 }}>Réévaluations : {t.reevaluations.slice(0, 5).map((r: any) => fmtTime(r.at)).join(' · ')}</div>}
      {reeval && (
        <Modal title="Réévaluation" onClose={() => setReeval(false)}>
          <div className="form">
            <Field label="TA"><input inputMode="numeric" value={f.TA} onChange={(x) => setF({ ...f, TA: x.target.value })} placeholder="120/80" /></Field>
            <Field label="FC"><input inputMode="numeric" value={f.FC} onChange={(x) => setF({ ...f, FC: x.target.value })} /></Field>
            <Field label="SpO2"><input inputMode="numeric" value={f.SpO2} onChange={(x) => setF({ ...f, SpO2: x.target.value })} /></Field>
            <Field label="Douleur (EVA)"><input value={f.pain} onChange={(x) => setF({ ...f, pain: x.target.value })} placeholder="3/10" /></Field>
            <Field label="Observation" wide><textarea rows={3} value={f.note} onChange={(x) => setF({ ...f, note: x.target.value })} /></Field>
          </div>
          <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy} onClick={saveReeval}>Enregistrer (horodatage serveur)</button>
        </Modal>
      )}
    </Card>
  );
}

/* ---------------- Bed request (encounter page) ---------------- */

export function BedRequestCard({ me, data, onDone }: { me: Me; data: any; onDone: () => void }) {
  const e = data.encounter, br = data.bedRequest;
  const dests = useApi<any[]>('/api/bed-destinations');
  const [dest, setDest] = useState('');
  const [note, setNote] = useState('');
  const { busy, run } = useBusy();
  const open = br && ['en_attente', 'lit_propose'].includes(br.status);
  const allowed = (can(me, 'bed.request') || can(me, 'bed.manage')) && e.status !== 'sorti' && !data.bed?.unit?.startsWith?.('PSY');
  if (!open && (!allowed || (e.kind !== 'urgence' && e.unit !== 'UHCD'))) return null;
  const send = () => run(async () => { await api(`/api/encounters/${e.id}/bed-requests`, 'POST', { destination: dest, note: note || undefined }); toast('Demande envoyée : la cellule (ou l\'unité, hors heures) est prévenue'); setDest(''); setNote(''); onDone(); });
  const cancel = () => run(async () => { await api(`/api/bed-requests/${br.id}/cancel`, 'POST', {}); toast('Demande annulée'); onDone(); });
  return (
    <Card title="Demande d'hospitalisation" icon="send">
      {open ? (
        <>
          <div className={`alert ${br.status === 'lit_propose' ? 'ok' : 'info'}`}><Icon name={br.status === 'lit_propose' ? 'check' : 'clock'} size={18} />
            <div><b>{br.status === 'lit_propose' ? `Lit proposé : ${br.bedLabel}` : 'En attente d\'un lit'}</b> — {br.unitName}{br.destinationLabel ? ` (${br.destinationLabel})` : ''}<div className="xs">Demandée par {br.requestedBy} il y a {since(br.requestedAt)}</div></div>
          </div>
          {br.refusals.length > 0 && <div className="small">{br.refusals.map((r: any, i: number) => <div key={i} className="row" style={{ gap: 6, marginTop: 4 }}><span className="badge danger">refus {r.unit}</span><span className="muted">{r.reason} · {fmtTime(r.at)}</span></div>)}</div>}
          {allowed && <button className="btn ghost small" style={{ marginTop: 10 }} disabled={busy} onClick={cancel}><Icon name="close" size={16} />Annuler la demande</button>}
        </>
      ) : (
        <>
          <p className="small muted">Choisissez l'orientation dans la liste convenue avec les services : la cellule de gestion des lits attribue sans négociation téléphonique. Chaque refus est tracé avec son motif.</p>
          <Field label="Orientation"><select value={dest} onChange={(x) => setDest(x.target.value)}><option value="">Choisir…</option>{dests.data?.map((d) => <option key={d.code} value={d.code}>{d.label} → {d.unit}</option>)}</select></Field>
          <div style={{ height: 8 }} />
          <Field label="Précision (facultatif)"><input value={note} onChange={(x) => setNote(x.target.value)} placeholder="Scope, isolement, chambre seule…" /></Field>
          <button className="btn primary block" style={{ marginTop: 12 }} disabled={busy || !dest} onClick={send}><Icon name="send" size={18} />Demander un lit</button>
        </>
      )}
    </Card>
  );
}

/* ---------------- Forecast discharge date (encounter page) ---------------- */

export function ForecastCard({ me, data, onDone }: { me: Me; data: any; onDone: () => void }) {
  const e = data.encounter, f = data.forecast;
  const reasons = useApi<Record<string, string>>('/api/discharge/reasons');
  const [date, setDate] = useState<string>(f?.forecastDate ?? '');
  const [reason, setReason] = useState<string>(f?.delayReason ?? '');
  const [detail, setDetail] = useState<string>(f?.delayDetail ?? '');
  const { busy, run } = useBusy();
  if (e.kind !== 'hospitalisation' || e.status === 'sorti' || !data.clinicalAccess) return null;
  const doctor = me.role === 'medecin' && can(me, 'clinical.write');
  const writer = can(me, 'clinical.write');
  const post = (path: string, body: unknown, msg: string) => run(async () => { await api(`/api/encounters/${e.id}/${path}`, 'POST', body); toast(msg); onDone(); });
  return (
    <Card title="Sortie prévisionnelle" icon="calendar">
      {f?.needsReason && <div className="alert danger"><Icon name="alert" size={18} /><div>{f.late ? 'Date de sortie dépassée' : 'Patient médicalement sortant'} : indiquez le motif d'attente (journées évitables suivies par le service et la direction).</div></div>}
      <dl className="kv">
        <dt>Date prévue</dt><dd>{f?.forecastDate ? <>{fmtDate(f.forecastDate)} {f.late && <span className="badge danger">dépassée</span>}</> : <span className="badge warn">non fixée</span>}</dd>
        <dt>Médicalement sortant</dt><dd>{f?.fitAt ? <>depuis le {fmtDateTime(f.fitAt)} · <b>{f.avoidableDays} j</b> d'attente</> : 'non'}</dd>
        {f?.delayLabel && <><dt>Motif d'attente</dt><dd>{f.delayLabel}{f.delayDetail ? ` — ${f.delayDetail}` : ''}</dd></>}
      </dl>
      {doctor && (
        <div className="row" style={{ gap: 8, marginTop: 12, alignItems: 'flex-end' }}>
          <Field label="Nouvelle date"><input type="date" min={todayISO()} value={date} onChange={(x) => setDate(x.target.value)} /></Field>
          <button className="btn soft small" disabled={busy || !date || date === f?.forecastDate} onClick={() => post('discharge-forecast', { date }, 'Date de sortie prévisionnelle enregistrée')}>Fixer</button>
          <button className={`btn small ${f?.fitAt ? 'ghost' : 'primary'}`} disabled={busy} onClick={() => post('medically-fit', { fit: !f?.fitAt }, f?.fitAt ? 'Statut retiré' : 'Patient déclaré médicalement sortant')}>{f?.fitAt ? 'Annuler « sortant »' : 'Médicalement sortant'}</button>
        </div>
      )}
      {writer && (f?.fitAt || f?.late) && (
        <div className="stack" style={{ marginTop: 12 }}>
          <Field label="Motif d'attente"><select value={reason} onChange={(x) => setReason(x.target.value)}><option value="">Choisir…</option>{Object.entries(reasons.data ?? {}).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <input value={detail} onChange={(x) => setDetail(x.target.value)} placeholder="Précision (structure contactée, date de réponse…)" />
          <button className="btn small" disabled={busy || !reason} onClick={() => post('delay-reason', { reason, detail }, 'Motif enregistré')}>Enregistrer le motif</button>
        </div>
      )}
    </Card>
  );
}

/* ---------------- Specialist opinions ---------------- */

function OpinionItem({ me, o, onDone }: { me: Me; o: any; onDone: () => void }) {
  const [answer, setAnswer] = useState('');
  const { busy, run } = useBusy();
  const canAnswer = o.status === 'demande' && me.role === 'medecin' && me.unit === o.unit;
  const send = () => run(async () => { await api(`/api/opinions/${o.id}/answer`, 'POST', { answer }); toast('Avis rendu : versé au dossier et signalé au demandeur'); onDone(); });
  const cancel = () => run(async () => { await api(`/api/opinions/${o.id}/cancel`, 'POST', {}); toast('Demande annulée'); onDone(); });
  return (
    <div className="task">
      <span className="li-ic" style={{ width: 36, height: 36 }}><Icon name="message" size={17} /></span>
      <div className="body">
        <div className="row" style={{ gap: 6 }}>
          <b>{o.unitName}</b>
          <span className={`badge ${o.urgency === 'immediat' ? 'danger' : o.urgency === 'urgent' ? 'warn' : ''}`}>{o.urgencyLabel}</span>
          {o.status === 'demande' ? <span className={`badge ${o.late ? 'danger' : 'info'}`}>{o.late ? `en retard · ${left(o.due)}` : `réponse attendue ${left(o.due)}`}</span>
            : o.status === 'repondu' ? <span className="badge ok">répondu en {o.waitedMin} min</span> : <span className="badge">{o.status}</span>}
          {o.reminders > 0 && <span className="badge warn">{o.reminders} relance(s)</span>}
        </div>
        <div className="small" style={{ marginTop: 4 }}><a href={`#/sejours/${o.encounterId}`}>{o.patientName}</a> — {o.question}</div>
        <div className="xs muted">Demandé par {o.requestedBy}, {fmtDateTime(o.requestedAt)}</div>
        {o.answer && <div className="alert ok" style={{ marginBottom: 0 }}><Icon name="check" size={18} /><div><b>{o.answeredBy}</b> ({fmtDateTime(o.answeredAt)}) : {o.answer}</div></div>}
        {canAnswer && (
          <div className="stack" style={{ marginTop: 8 }}>
            <textarea rows={3} value={answer} onChange={(x) => setAnswer(x.target.value)} placeholder="Avis, conduite à tenir, orientation proposée…" />
            <button className="btn primary small" disabled={busy || answer.trim().length < 10} onClick={send}><Icon name="send" size={16} />Rendre l'avis</button>
          </div>
        )}
        {o.status === 'demande' && !canAnswer && me.role === 'medecin' && <button className="btn ghost small" style={{ marginTop: 6 }} disabled={busy} onClick={cancel}>Annuler</button>}
      </div>
    </div>
  );
}

export function OpinionsTab({ me, data }: { me: Me; data: any }) {
  const e = data.encounter;
  const list = useApi<any[]>(`/api/encounters/${e.id}/opinions`);
  const meta = useApi<any>('/api/opinions/meta');
  const [f, setF] = useState({ unit: '', urgency: 'urgent', question: '' });
  const { busy, run } = useBusy();
  const ask = () => run(async () => { await api(`/api/encounters/${e.id}/opinions`, 'POST', f); toast('Demande d\'avis envoyée : tâche créée pour les médecins de l\'unité'); setF({ unit: '', urgency: 'urgent', question: '' }); void list.reload(); });
  return (
    <div className="grid-side">
      <Card title="Avis demandés pour ce séjour" icon="message">
        {!list.data ? <Spinner /> : list.data.length ? list.data.map((o) => <OpinionItem key={o.id} me={me} o={o} onDone={() => void list.reload()} />) : <Empty icon="message">Aucun avis demandé.</Empty>}
      </Card>
      {me.role === 'medecin' && can(me, 'clinical.write') && e.status !== 'sorti' && (
        <Card title="Demander un avis" icon="send">
          <p className="small muted">Demande écrite et tracée au lieu d'un appel : l'unité sollicitée reçoit une tâche, accède au dossier le temps de l'avis, et sa réponse est versée au dossier.</p>
          <div className="stack">
            <Field label="Unité"><select value={f.unit} onChange={(x) => setF({ ...f, unit: x.target.value })}><option value="">Choisir…</option>{meta.data?.units.filter((u: any) => u.code !== e.unit).map((u: any) => <option key={u.code} value={u.code}>{u.name}</option>)}</select></Field>
            <Field label="Délai"><div className="seg">{Object.entries({ immediat: 'Immédiat', urgent: 'Urgent', programme: 'Dans la journée' }).map(([k, l]) => <button key={k} className={f.urgency === k ? 'on' : ''} onClick={() => setF({ ...f, urgency: k })}>{l}</button>)}</div></Field>
            <Field label="Question posée"><textarea rows={4} value={f.question} onChange={(x) => setF({ ...f, question: x.target.value })} placeholder="Contexte, examens disponibles, question précise…" /></Field>
            <button className="btn primary" disabled={busy || !f.unit || f.question.trim().length < 10} onClick={ask}><Icon name="send" size={18} />Envoyer la demande</button>
          </div>
        </Card>
      )}
    </div>
  );
}

export function OpinionsPage({ me }: { me: Me }) {
  const list = useApi<any[]>('/api/opinions');
  const open = (list.data ?? []).filter((o) => o.status === 'demande');
  const done = (list.data ?? []).filter((o) => o.status !== 'demande');
  return (
    <>
      <PageHeader title="Avis spécialisés" sub={`Demandes adressées à ${me.unit ?? 'votre unité'} : délai de réponse suivi, relance automatique, réponse versée au dossier.`} />
      {!list.data ? <Spinner /> : (
        <>
          <Card title={`À traiter (${open.length})`} icon="message">{open.length ? open.map((o) => <OpinionItem key={o.id} me={me} o={o} onDone={() => void list.reload()} />) : <Empty icon="check">Aucune demande en attente.</Empty>}</Card>
          {done.length > 0 && <Card title="Récemment traitées" icon="check">{done.slice(0, 10).map((o) => <OpinionItem key={o.id} me={me} o={o} onDone={() => void list.reload()} />)}</Card>}
        </>
      )}
    </>
  );
}

/* ---------------- Bed flow: request queue and forecast (beds page) ---------------- */

export function BedFlow({ me, beds, tick, onChange }: { me: Me; beds: any[]; tick: number; onChange: () => void }) {
  const q = useApi<any>('/api/bed-requests', [tick]);
  const fc = useApi<any>('/api/beds/forecast', [tick]);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [refuse, setRefuse] = useState<Record<string, string>>({});
  const { busy, run } = useBusy();
  const reload = () => { void q.reload(); void fc.reload(); onChange(); };
  const propose = (id: string) => run(async () => { await api(`/api/bed-requests/${id}/propose`, 'POST', { bedId: pick[id] }); toast('Lit proposé et réservé'); reload(); });
  const doRefuse = (id: string) => run(async () => { await api(`/api/bed-requests/${id}/refuse`, 'POST', { reason: refuse[id] }); toast('Refus tracé : la demande reste ouverte'); reload(); });
  if (!q.data || !fc.data) return <Spinner />;
  const h = q.data.cellHours;
  return (
    <>
      <div className={`alert ${q.data.cellOpen ? 'ok' : 'warn'}`}><Icon name="clock" size={18} /><div>Cellule de gestion des lits <b>{q.data.cellOpen ? 'ouverte' : 'fermée'}</b> (semaine {h.weekdayStart} h – {h.weekdayEnd} h{h.weekend ? ', week-end compris' : ', fermée le week-end'}). {q.data.cellOpen ? 'Les demandes arrivent au gestionnaire de lits.' : 'Mode hors heures : l\'unité receveuse décide, le gestionnaire est informé à la réouverture.'}</div></div>
      <div className="grid2">
        <Card title={`Demandes d'hospitalisation (${q.data.open.length})`} icon="send">
          {q.data.open.length ? q.data.open.map((r: any) => {
            const free = beds.filter((b) => b.unit === r.unit && b.status === 'libre' && !b.capacity_state.startsWith('ferme') && b.canPlace);
            const mayRefuse = can(me, 'bed.manage') || me.unit === r.unit;
            return (
              <div key={r.id} className="task">
                {r.triageLevel ? <Tri level={r.triageLevel} /> : <span className="li-ic" style={{ width: 36, height: 36 }}><Icon name="bed" size={17} /></span>}
                <div className="body">
                  <div className="t"><a href={`#/sejours/${r.encounterId}`}>{r.patientName}</a> <span className="muted small">· {r.fromUnit} → {r.unitName}</span></div>
                  <div className="detail">{r.destinationLabel ?? 'Lit précis demandé'} · {r.reason}</div>
                  <div className="row" style={{ gap: 6, marginTop: 4 }}>
                    <span className={`badge ${r.waitedMin > 240 ? 'danger' : r.waitedMin > 120 ? 'warn' : ''}`}><Icon name="clock" size={13} />{Math.floor(r.waitedMin / 60)} h {String(r.waitedMin % 60).padStart(2, '0')}</span>
                    {r.status === 'lit_propose' && <span className="badge ok">lit proposé : {r.bedLabel}</span>}
                    {r.refusals.map((x: any, i: number) => <span key={i} className="badge danger" title={fmtDateTime(x.at)}>refus {x.unit} : {x.reason}</span>)}
                  </div>
                  {can(me, 'bed.update') && (
                    <div className="row" style={{ gap: 6, marginTop: 8 }}>
                      {free.length > 0 && <><select className="small-select" value={pick[r.id] ?? ''} onChange={(x) => setPick({ ...pick, [r.id]: x.target.value })}><option value="">Lit libre…</option>{free.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</select>
                        <button className="btn soft small" disabled={busy || !pick[r.id]} onClick={() => propose(r.id)}>Proposer</button></>}
                      {mayRefuse && <><select className="small-select" value={refuse[r.id] ?? ''} onChange={(x) => setRefuse({ ...refuse, [r.id]: x.target.value })}><option value="">Motif de refus…</option>{Object.entries(q.data.reasons).map(([k, l]) => <option key={k} value={k}>{l as string}</option>)}</select>
                        <button className="btn ghost small" disabled={busy || !refuse[r.id]} onClick={() => doRefuse(r.id)}>Refuser</button></>}
                    </div>
                  )}
                </div>
              </div>
            );
          }) : <Empty icon="check">Aucune demande en attente.</Empty>}
        </Card>
        <Card title="Prévision pour demain" icon="calendar">
          <p className="xs muted">Solde = lits libres + sorties attendues − entrées programmées − BJML − demandes en attente. BJML : 80e percentile des admissions non programmées du même jour de semaine sur 8 semaines.</p>
          <div className="table-wrap">
            <table className="grid-table">
              <thead><tr><th>Unité</th><th title="Lits libres">Libres</th><th title="Sorties attendues (date prévisionnelle ≤ demain, lits libérés)">Sorties</th><th title="Entrées programmées demain">Prog.</th><th title="Besoin journalier minimal en lits">BJML</th><th title="Demandes en attente">Dem.</th><th>Solde</th></tr></thead>
              <tbody>{fc.data.units.map((u: any) => (
                <tr key={u.unit}><td><b>{u.unit}</b></td><td>{u.libres}</td><td>{u.expectedOut}</td><td title={u.plannedList.map((p: any) => p.label).join(', ')}>{u.planned}</td><td>{u.bjml}</td><td>{u.pendingRequests}</td>
                  <td><span className={`badge ${u.balance < 0 ? 'danger' : u.balance === 0 ? 'warn' : 'ok'}`}>{u.balance > 0 ? '+' : ''}{u.balance}</span></td></tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
        <Card title="Journées évitables en cours" icon="door">
          {fc.data.avoidable.length ? fc.data.avoidable.map((a: any) => (
            <div key={a.reason} className="row" style={{ marginBottom: 8 }}><span className="small">{a.label}</span><span className="spacer" /><span className={`badge ${a.reason === 'non_renseigne' ? 'danger' : 'warn'}`}>{a.days} j · {a.patients} patient(s)</span></div>
          )) : <Empty icon="check">Aucun patient médicalement sortant en attente.</Empty>}
        </Card>
        <Card title="Refus sur 30 jours · ROR" icon="list">
          {q.data.refusals.length ? q.data.refusals.map((r: any, i: number) => <div key={i} className="row" style={{ marginBottom: 6 }}><span className="badge">{r.unit}</span><span className="small">{r.label}</span><span className="spacer" /><b className="small">{r.n}</b></div>) : <Empty>Aucun refus.</Empty>}
          <div className="xs muted" style={{ marginTop: 12 }}>Publication automatique au ROR à chaque changement de lit (simulée) :</div>
          {fc.data.ror.map((r: any) => { const [o, l] = r.snapshot.split('|'); return <div key={r.unit} className="xs" style={{ marginTop: 4 }}><b>{r.unit}</b> · {l} libres / {o} ouverts · {fmtTime(r.at)}</div>; })}
        </Card>
      </div>
    </>
  );
}

/* ---------------- Psychiatry: legal deadlines ---------------- */

const STATE: Record<string, [string, string]> = {
  fait: ['fait', 'ok'], fait_hors_delai: ['hors délai', 'danger'], a_faire: ['à faire', ''], bientot: ['bientôt', 'warn'], en_retard: ['en retard', 'danger'], a_venir: ['à venir', ''],
};

export function PsyPage({ me, id }: { me: Me; id?: string }) {
  const [tab, setTab] = useState<'mesures' | 'registre'>('mesures');
  const list = useApi<any[]>('/api/psy/measures');
  const [creating, setCreating] = useState(false);
  if (id) return <PsyMeasure me={me} id={id} />;
  return (
    <>
      <PageHeader title="Psychiatrie — soins sans consentement" sub="Pièces, délais légaux et registre d'isolement et de contention, calculés par des règles fixes (aucune IA). Horodatages serveur non modifiables."
        actions={me.unit === 'PSY' && <button className="btn primary" onClick={() => setCreating(true)}><Icon name="plus" size={18} />Nouvelle mesure</button>} />
      <div className="tabs"><button className={tab === 'mesures' ? 'on' : ''} onClick={() => setTab('mesures')}><Icon name="scale" size={16} />Mesures en cours</button><button className={tab === 'registre' ? 'on' : ''} onClick={() => setTab('registre')}><Icon name="list" size={16} />Registre isolement / contention</button></div>
      {tab === 'registre' ? <PsyRegister /> : !list.data ? <Spinner /> : list.data.length ? (
        <div className="board">
          {list.data.map((m) => (
            <a key={m.id} className="pcard" href={`#/psychiatrie/${m.id}`}>
              <span className="li-ic" style={{ width: 46, height: 46, borderRadius: 14 }}><Icon name="scale" /></span>
              <div className="body">
                <div className="row" style={{ gap: 6 }}><span className="name">{m.patientName}</span><span className="badge brand">{m.mode}</span></div>
                <div className="motif">Admission le {fmtDateTime(m.startedAt)} · J{Math.floor((Date.now() - Date.parse(m.startedAt)) / 86_400_000)}</div>
                <div className="row" style={{ gap: 6 }}>
                  {m.next && <span className={`badge ${STATE[m.next.state]?.[1] ?? ''}`}><Icon name="timer" size={13} />{m.next.label.split('(')[0].trim()} · {left(m.next.due)}</span>}
                  {m.late > 0 && <span className="badge danger">{m.late} en retard</span>}
                  {m.lateSigned > 0 && <span className="badge danger">{m.lateSigned} hors délai</span>}
                  {m.restraints.some((r: any) => !r.endedAt) && <span className="badge warn">isolement / contention en cours</span>}
                </div>
              </div>
            </a>
          ))}
        </div>
      ) : <Card><Empty icon="scale">Aucune mesure en cours.</Empty></Card>}
      {creating && <NewMeasure me={me} onClose={() => setCreating(false)} onDone={(mid) => { setCreating(false); go(`/psychiatrie/${mid}`); }} />}
    </>
  );
}

function NewMeasure({ onClose, onDone }: { me: Me; onClose: () => void; onDone: (id: string) => void }) {
  const encs = useApi<any[]>('/api/encounters?unit=PSY');
  const measures = useApi<any[]>('/api/psy/measures');
  const rules = useApi<any>('/api/psy/rules');
  const [f, setF] = useState({ encounterId: '', mode: 'SDT', tiersName: '', tiersRelation: '' });
  const { busy, run } = useBusy();
  const taken = new Set((measures.data ?? []).map((m) => m.patientId));
  const choices = (encs.data ?? []).filter((e) => !taken.has(e.patient.id));
  const save = () => run(async () => {
    const e = choices.find((x) => x.id === f.encounterId)!;
    const r = await api<{ id: string }>('/api/psy/measures', 'POST', { patientId: e.patient.id, encounterId: e.id, mode: f.mode, tiers: f.mode.startsWith('SDT') ? { name: f.tiersName, relation: f.tiersRelation } : null });
    toast('Mesure ouverte : échéancier légal calculé'); onDone(r.id);
  });
  return (
    <Modal title="Nouvelle mesure de soins sans consentement" onClose={onClose}>
      <div className="stack">
        <Field label="Patient hospitalisé en psychiatrie"><select value={f.encounterId} onChange={(x) => setF({ ...f, encounterId: x.target.value })}><option value="">Choisir…</option>{choices.map((e) => <option key={e.id} value={e.id}>{e.patient.name} — {e.bedLabel ?? 'sans lit'}</option>)}</select></Field>
        <Field label="Mode d'admission"><select value={f.mode} onChange={(x) => setF({ ...f, mode: x.target.value })}>{Object.entries(rules.data?.modes ?? {}).map(([k, l]) => <option key={k} value={k}>{l as string}</option>)}</select></Field>
        {f.mode.startsWith('SDT') && <><Field label="Tiers demandeur"><input value={f.tiersName} onChange={(x) => setF({ ...f, tiersName: x.target.value })} /></Field><Field label="Lien avec le patient"><input value={f.tiersRelation} onChange={(x) => setF({ ...f, tiersRelation: x.target.value })} /></Field></>}
        {!choices.length && <p className="small muted">Aucun patient de l'unité sans mesure en cours.</p>}
        <button className="btn primary" disabled={busy || !f.encounterId} onClick={save}>Ouvrir la mesure (horodatage serveur)</button>
      </div>
    </Modal>
  );
}

function PsyMeasure({ me, id }: { me: Me; id: string }) {
  const m = useApi<any>(`/api/psy/measures/${id}`);
  const [sign, setSign] = useState<any | null>(null);
  const [restraint, setRestraint] = useState(false);
  const { busy, run } = useBusy();
  if (m.error) return <div className="alert danger"><Icon name="alert" />{m.error}</div>;
  if (!m.data) return <Spinner />;
  const d = m.data;
  const act = (path: string, msg: string, body: unknown = {}) => run(async () => { const r = await api<any>(path, 'POST', body); toast(r?.lapsed ? 'Renouvelé — hors délai, tracé comme tel' : msg); void m.reload(); });
  const psychiatrist = me.role === 'medecin' && me.unit === 'PSY';
  const bureau = me.role === 'secretaire' || psychiatrist;
  return (
    <>
      <PageHeader back="#/psychiatrie" title={d.patientName} sub={<>{d.modeLabel} · admission le {fmtDateTime(d.startedAt)}{d.tiers?.name ? ` · tiers : ${d.tiers.name}` : ''}</>}
        actions={<><button className="btn ghost" onClick={() => window.open(`/api/psy/measures/${id}/jld-file`, '_blank', 'noopener')}><Icon name="printer" size={18} />Dossier pour le juge</button>
          {d.encounterId && <a className="btn ghost" href={`#/sejours/${d.encounterId}`}>Séjour</a>}</>} />
      <div className="grid-side">
        <Card title="Pièces et échéances" icon="scale" flush>
          <div className="list psy-items">
            {d.items.map((i: any) => {
              const [label, tone] = STATE[i.state] ?? [i.state, ''];
              const allowed = !i.doc && d.status === 'active' && (i.signer === 'psychiatre' ? psychiatrist : i.signer === 'medecin' ? me.role === 'medecin' : bureau);
              return (
                <div key={i.kind} className="li">
                  <span className={`li-ic ${tone === 'ok' ? 'ok' : ''}`}><Icon name={i.doc ? 'check' : 'timer'} size={18} /></span>
                  <div className="body">
                    <div className="t">{i.label}</div>
                    <div className="s">{i.doc ? <>{i.doc.author} · {fmtDateTime(i.doc.signedAt)}</> : <>{i.signerLabel} · échéance {fmtDateTime(i.due)} ({left(i.due)})</>}</div>
                    <div className="xs muted">{i.note}</div>
                  </div>
                  <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    <span className={`badge ${tone}`}>{label}</span>
                    {allowed && <button className="btn soft small" onClick={() => setSign(i)}>Signer</button>}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
        <div>
          <Card title="Isolement et contention" icon="lock" actions={psychiatrist && <button className="btn soft small" onClick={() => setRestraint(true)}><Icon name="plus" size={15} />Décision</button>}>
            <p className="xs muted">Isolement : 12 h par décision, 48 h au total ; contention : 6 h et 24 h. Au-delà, information du juge sans délai (art. L3222-5-1).</p>
            {d.restraints.length ? d.restraints.map((r: any) => (
              <div key={r.id} className="task">
                <div className="body">
                  <div className="row" style={{ gap: 6 }}><b>{r.label}</b>{r.endedAt ? <span className="badge">levée {fmtTime(r.endedAt)}</span> : <span className={`badge ${r.expired ? 'danger' : isLate(new Date(Date.parse(r.currentUntil) - 3_600_000).toISOString()) ? 'warn' : 'info'}`}>jusqu'à {fmtTime(r.currentUntil)} · {left(r.currentUntil)}</span>}{r.needsJld && <span className="badge danger">juge à informer</span>}</div>
                  <div className="small" style={{ marginTop: 4 }}>{r.reason}</div>
                  <div className="xs muted">Début {fmtDateTime(r.startedAt)} · {r.totalH} h cumulées · {r.decisions.length} décision(s){r.jldInformedAt ? ` · juge informé ${fmtDateTime(r.jldInformedAt)}` : ''}</div>
                  {!r.endedAt && (
                    <div className="row" style={{ gap: 6, marginTop: 8 }}>
                      {psychiatrist && <button className="btn primary small" disabled={busy} onClick={() => act(`/api/psy/restraints/${r.id}/renew`, 'Renouvelé')}>Renouveler</button>}
                      {(psychiatrist || me.role === 'infirmier') && <button className="btn ghost small" disabled={busy} onClick={() => act(`/api/psy/restraints/${r.id}/end`, 'Mesure levée')}>Lever</button>}
                      {bureau && r.needsJld && <button className="btn danger small" disabled={busy} onClick={() => act(`/api/psy/restraints/${r.id}/jld-informed`, 'Information du juge tracée')}>Juge informé</button>}
                    </div>
                  )}
                </div>
              </div>
            )) : <Empty icon="check">Aucune mesure.</Empty>}
          </Card>
          {bureau && d.status === 'active' && <Card title="Levée de la mesure" icon="door"><button className="btn ghost block" disabled={busy} onClick={() => { if (confirm('Lever la mesure de soins sans consentement ?')) act(`/api/psy/measures/${id}/end`, 'Mesure levée', { reason: 'certificat de levée' }); }}>Enregistrer la levée</button></Card>}
        </div>
      </div>
      {sign && <SignModal measureId={id} item={sign} onClose={() => setSign(null)} onDone={() => { setSign(null); void m.reload(); }} />}
      {restraint && <RestraintModal patientId={d.patientId} measureId={id} onClose={() => setRestraint(false)} onDone={() => { setRestraint(false); void m.reload(); }} />}
    </>
  );
}

function SignModal({ measureId, item, onClose, onDone }: { measureId: string; item: any; onClose: () => void; onDone: () => void }) {
  const received = item.signer === 'externe' || ['demande_tiers', 'arrete_prefet'].includes(item.kind);
  const [f, setF] = useState({ text: '', authorName: '', documentDate: '' });
  const { busy, run } = useBusy();
  const save = () => run(async () => {
    await api(`/api/psy/measures/${measureId}/documents`, 'POST', { kind: item.kind, text: f.text, authorName: received ? f.authorName : undefined, documentDate: f.documentDate || undefined });
    toast('Pièce enregistrée, horodatée par le serveur'); onDone();
  });
  return (
    <Modal title={item.label} onClose={onClose}>
      <p className="small muted">{item.note} {received ? 'Pièce reçue : indiquez son auteur.' : 'Vous signez en votre nom ; l\'heure est celle du serveur et ne peut pas être modifiée.'}</p>
      <div className="stack">
        {received && <Field label="Auteur de la pièce"><input value={f.authorName} onChange={(x) => setF({ ...f, authorName: x.target.value })} placeholder="Dr …, tiers, préfecture…" /></Field>}
        {item.kind === 'certificat_initial_1' && <Field label="Date du certificat"><input type="date" max={todayISO()} value={f.documentDate} onChange={(x) => setF({ ...f, documentDate: x.target.value })} /></Field>}
        <Field label={received ? 'Résumé / contenu' : 'Contenu circonstancié'}><textarea rows={6} value={f.text} onChange={(x) => setF({ ...f, text: x.target.value })} /></Field>
        <button className="btn primary" disabled={busy || f.text.trim().length < 15 || (received && !f.authorName.trim())} onClick={save}><Icon name="check" size={18} />Enregistrer la pièce</button>
      </div>
    </Modal>
  );
}

function RestraintModal({ patientId, measureId, onClose, onDone }: { patientId: string; measureId: string; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ kind: 'isolement', reason: '' });
  const { busy, run } = useBusy();
  const save = () => run(async () => { await api('/api/psy/restraints', 'POST', { patientId, measureId, ...f }); toast('Décision enregistrée : échéance calculée'); onDone(); });
  return (
    <Modal title="Décision d'isolement ou de contention" onClose={onClose}>
      <div className="stack">
        <Field label="Mesure"><div className="seg"><button className={f.kind === 'isolement' ? 'on' : ''} onClick={() => setF({ ...f, kind: 'isolement' })}>Isolement (12 h)</button><button className={f.kind === 'contention' ? 'on' : ''} onClick={() => setF({ ...f, kind: 'contention' })}>Contention (6 h)</button></div></Field>
        <Field label="Motivation (danger immédiat ou imminent, alternatives tentées)"><textarea rows={4} value={f.reason} onChange={(x) => setF({ ...f, reason: x.target.value })} /></Field>
        <button className="btn primary" disabled={busy || f.reason.trim().length < 10} onClick={save}>Décider</button>
      </div>
    </Modal>
  );
}

function PsyRegister() {
  const r = useApi<any[]>('/api/psy/register');
  if (!r.data) return <Spinner />;
  return (
    <Card title="Registre (art. L3222-5-1 CSP)" icon="list" flush>
      <p className="xs muted" style={{ padding: '0 16px' }}>Établi à partir des décisions elles-mêmes : rien n'est ressaisi.</p>
      {r.data.length ? <div className="list">{r.data.map((x) => (
        <ListItem key={x.id} icon="lock" title={<>{x.label} — {x.patientName} <span className="xs muted">{x.ipp}</span></>}
          sub={`Décidé par ${x.decidedBy} le ${fmtDateTime(x.startedAt)} · ${x.renewals} renouvellement(s) · ${x.totalH} h${x.endedAt ? ` · levé ${fmtDateTime(x.endedAt)}` : ' · en cours'}`}
          meta={x.needsJld ? <span className="badge danger">juge à informer</span> : x.beyondTotal ? <span className="badge warn">au-delà de la durée</span> : null} />
      ))}</div> : <Empty>Registre vide.</Empty>}
    </Card>
  );
}
