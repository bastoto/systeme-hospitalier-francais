import { useState, type ReactNode } from 'react';
import { api, Card, Empty, Field, fmtDate, fmtDateTime, fmtTime, go, Icon, ListItem, Modal, PageHeader, RTable, since, Spinner, Stat, toast, useApi, useBusy } from '../ui.tsx';
import { can, type Me } from '../App.tsx';

/* Phase 2: discharge orientation (ViaTrajectoire) and home checklist, ED discharge pack, transport,
   theatre programming, RPU and billing, coding readiness, indicator factory. */

const todayISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });
const addDays = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const frDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const pctTxt = (v: number | null | undefined, unit = ' %') => (v === null || v === undefined ? '—' : `${v}${unit}`);

/* ---------------- Orientation and home discharge (encounter tab) ---------------- */

const ORI_STATUS: Record<string, [string, string]> = { brouillon: ['Brouillon', 'warn'], envoyee: ['Envoyée', 'info'], admission_confirmee: ['Admission confirmée', 'ok'], annulee: ['Annulée', ''] };
const TARGET_STATUS: Record<string, [string, string]> = { envoyee: ['Envoyée', 'info'], en_etude: ['En étude', 'info'], accord: ['Accord', 'ok'], refus: ['Refus', 'danger'], liste_attente: ['Liste d\'attente', 'warn'], retiree: ['Retirée', ''], confirmee: ['Confirmée', 'ok'] };

export function ParcoursTab({ me, data }: { me: Me; data: any }) {
  const e = data.encounter;
  const o = useApi<any>(`/api/encounters/${e.id}/orientation`);
  const meta = useApi<any>('/api/orientation/meta');
  const { busy, run } = useBusy();
  if (!o.data || !meta.data) return <Spinner />;
  const canCreate = can(me, 'orientation.medical') || can(me, 'orientation.social');
  const open = (o.data.orientations as any[]).filter((x) => ['brouillon', 'envoyee'].includes(x.status)).map((x) => x.kind);
  const create = (kind: string) => run(async () => { await api(`/api/encounters/${e.id}/orientation`, 'POST', { kind }); toast('Demande créée : volet médical pré-rempli depuis le dossier'); await o.reload(); });
  const had = () => run(async () => { const r = await api<any>(`/api/encounters/${e.id}/had-pack`, 'POST', {}); toast('Dossier HAD assemblé : à valider, puis envoi MSSanté'); go(`/documents/${r.id}`); });
  return (
    <div className="grid-side">
      <div>
        {o.data.orientations.length === 0 && <Card><Empty icon="route">Aucune demande d'orientation. Une demande ViaTrajectoire se crée en un clic : le volet médical est repris du dossier.</Empty></Card>}
        {o.data.orientations.map((x: any) => <OrientationCard key={x.id} me={me} o={x} onChange={() => void o.reload()} />)}
        {canCreate && e.status !== 'sorti' && (
          <Card title="Nouvelle demande d'orientation" icon="plus">
            <div className="row" style={{ gap: 8 }}>
              {Object.entries(meta.data.kinds as Record<string, string>).map(([k, l]) => <button key={k} className="btn soft small" disabled={busy || open.includes(k)} onClick={() => create(k)}>{l}</button>)}
            </div>
            <p className="xs muted" style={{ marginTop: 8 }}>Règle de l'établissement : {meta.data.maxParallel} établissements au plus sollicités en même temps ; relance automatique après {meta.data.reminderHours} h sans réponse.</p>
          </Card>
        )}
      </div>
      <div>
        <HomeChecklist me={me} encId={e.id} checklist={o.data.checklist} meta={meta.data} fit={o.data.fit} onChange={() => void o.reload()} />
        {me.role === 'medecin' && e.status !== 'sorti' && (
          <Card title="Hospitalisation à domicile" icon="send">
            <p className="small muted">Le dossier HAD (prescriptions, notes, résultats, allergies, coordonnées) est assemblé depuis le dossier et envoyé en un seul envoi MSSanté après votre validation.</p>
            <button className="btn primary block" disabled={busy} onClick={had}><Icon name="file" size={18} />Préparer le dossier HAD</button>
          </Card>
        )}
      </div>
    </div>
  );
}

function OrientationCard({ me, o, onChange }: { me: Me; o: any; onChange: () => void }) {
  const [med, setMed] = useState({ autonomy: o.medical?.autonomy ?? '', careNeeds: o.medical?.careNeeds ?? '', goals: o.medical?.goals ?? '' });
  const [soc, setSoc] = useState({ ...o.social });
  const [pick, setPick] = useState<string[]>([]);
  const [answer, setAnswer] = useState<Record<string, { status: string; date: string }>>({});
  const { busy, run } = useBusy();
  const draft = o.status === 'brouillon';
  const [label, tone] = ORI_STATUS[o.status] ?? [o.status, ''];
  const post = (path: string, body: unknown, msg: string, method = 'POST') => run(async () => { await api(path, method, body); toast(msg); onChange(); });
  const targeted = new Set(o.targets.map((t: any) => t.establishment));
  const active = o.targets.filter((t: any) => ['envoyee', 'en_etude', 'accord', 'liste_attente'].includes(t.status)).length;
  return (
    <Card title={`${o.kindLabel}`} icon="route" actions={<span className={`badge ${tone}`}>{label}</span>}>
      <h3 className="small" style={{ margin: '4px 0 8px' }}>Volet médical {o.medicalSigned ? <span className="badge ok">signé par {o.medicalSigned.by}</span> : <span className="badge warn">à signer</span>}</h3>
      {o.medical ? (
        <>
          <div className="alert info"><Icon name="zap" size={18} /><div className="small">Pré-rempli depuis le dossier, sans ressaisie : {o.medical.sources.join(', ')}.</div></div>
          <dl className="kv">
            <dt>Motif</dt><dd>{o.medical.reason}</dd>
            <dt>Diagnostics</dt><dd>{o.medical.diagnoses.join(' ; ') || '—'}</dd>
            <dt>Allergies</dt><dd>{o.medical.allergies.join(' ; ') || 'Aucune connue'}</dd>
            <dt>Traitements</dt><dd>{o.medical.treatments.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{o.medical.treatments.map((t: string) => <li key={t} className="small">{t}</li>)}</ul> : '—'}</dd>
          </dl>
          {draft && me.role === 'medecin' ? (
            <div className="form" style={{ marginTop: 10 }}>
              <Field label="Autonomie (à compléter)" wide><textarea rows={2} value={med.autonomy} onChange={(x) => setMed({ ...med, autonomy: x.target.value })} /></Field>
              <Field label="Soins requis (à compléter)" wide><textarea rows={2} value={med.careNeeds} onChange={(x) => setMed({ ...med, careNeeds: x.target.value })} /></Field>
              <Field label="Objectifs" wide><input value={med.goals} onChange={(x) => setMed({ ...med, goals: x.target.value })} /></Field>
              <div className="row wide" style={{ gap: 8 }}>
                <button className="btn small" disabled={busy} onClick={() => post(`/api/orientation/${o.id}`, { part: 'medical', patch: med }, 'Volet médical enregistré', 'PATCH')}>Enregistrer</button>
                <button className="btn primary small" disabled={busy} onClick={() => run(async () => { await api(`/api/orientation/${o.id}`, 'PATCH', { part: 'medical', patch: med }); await api(`/api/orientation/${o.id}/sign`, 'POST', { part: 'medical' }); toast('Volet médical signé'); onChange(); })}><Icon name="check" size={16} />Signer le volet médical</button>
              </div>
            </div>
          ) : <dl className="kv" style={{ marginTop: 8 }}><dt>Autonomie</dt><dd>{o.medical.autonomy || '—'}</dd><dt>Soins requis</dt><dd>{o.medical.careNeeds || '—'}</dd><dt>Objectifs</dt><dd>{o.medical.goals || '—'}</dd></dl>}
        </>
      ) : <p className="small muted">Contenu médical réservé à l'équipe soignante (secret médical).</p>}

      <h3 className="small" style={{ margin: '16px 0 8px' }}>Volet social {o.socialSigned ? <span className="badge ok">signé par {o.socialSigned.by}</span> : <span className="badge warn">à signer</span>}</h3>
      {draft && can(me, 'orientation.social') ? (
        <div className="form">
          <Field label="Mode de vie, logement" wide><input value={soc.living} onChange={(x) => setSoc({ ...soc, living: x.target.value })} /></Field>
          <Field label="Entourage"><input value={soc.entourage} onChange={(x) => setSoc({ ...soc, entourage: x.target.value })} /></Field>
          <Field label="Aides en place"><input value={soc.currentHelp} onChange={(x) => setSoc({ ...soc, currentHelp: x.target.value })} /></Field>
          <Field label="Mesure de protection"><input value={soc.protection} onChange={(x) => setSoc({ ...soc, protection: x.target.value })} /></Field>
          <Field label="Situation financière"><input value={soc.financial} onChange={(x) => setSoc({ ...soc, financial: x.target.value })} /></Field>
          <Field label="Souhaits du patient" wide><input value={soc.wishes} onChange={(x) => setSoc({ ...soc, wishes: x.target.value })} /></Field>
          <label className="check wide"><input type="checkbox" checked={soc.consent} onChange={(x) => setSoc({ ...soc, consent: x.target.checked })} />Le patient (ou son représentant) consent à la démarche</label>
          <div className="row wide" style={{ gap: 8 }}>
            <button className="btn small" disabled={busy} onClick={() => post(`/api/orientation/${o.id}`, { part: 'social', patch: soc }, 'Volet social enregistré', 'PATCH')}>Enregistrer</button>
            <button className="btn primary small" disabled={busy} onClick={() => run(async () => { await api(`/api/orientation/${o.id}`, 'PATCH', { part: 'social', patch: soc }); await api(`/api/orientation/${o.id}/sign`, 'POST', { part: 'social' }); toast('Volet social signé'); onChange(); })}><Icon name="check" size={16} />Signer le volet social</button>
          </div>
        </div>
      ) : <dl className="kv"><dt>Mode de vie</dt><dd>{o.social.living || '—'}</dd><dt>Entourage</dt><dd>{o.social.entourage || '—'}</dd><dt>Souhaits</dt><dd>{o.social.wishes || '—'}</dd></dl>}

      {o.targets.length > 0 && (
        <>
          <h3 className="small" style={{ margin: '16px 0 8px' }}>Établissements sollicités ({active}/{o.maxParallel} en cours)</h3>
          {o.targets.map((t: any) => {
            const [l, c] = TARGET_STATUS[t.status] ?? [t.status, ''];
            const a = answer[t.id] ?? { status: 'accord', date: addDays(todayISO(), 2) };
            return (
              <div key={t.id} className="task">
                <div className="body">
                  <div className="t">{t.establishment}</div>
                  <div className="detail">Envoyée {fmtDateTime(t.sentAt)}{t.reminders ? ` · ${t.reminders} relance(s) automatique(s)` : ''}{t.proposedDate ? ` · admission proposée le ${fmtDate(t.proposedDate)}` : ''}{t.reason ? ` · ${t.reason}` : ''}</div>
                  {['envoyee', 'en_etude', 'liste_attente'].includes(t.status) && (
                    <div className="row" style={{ gap: 6, marginTop: 6 }}>
                      <span className="xs muted">Démo — réponse de l'établissement :</span>
                      <select className="small-select" value={a.status} onChange={(x) => setAnswer({ ...answer, [t.id]: { ...a, status: x.target.value } })}><option value="accord">Accord</option><option value="refus">Refus</option><option value="en_etude">En étude</option><option value="liste_attente">Liste d'attente</option></select>
                      {a.status === 'accord' && <input type="date" style={{ width: 150 }} value={a.date} onChange={(x) => setAnswer({ ...answer, [t.id]: { ...a, date: x.target.value } })} />}
                      <button className="btn ghost small" disabled={busy} onClick={() => post(`/api/orientation/targets/${t.id}/answer`, { status: a.status, proposedDate: a.date, reason: a.status === 'refus' ? 'Pas de place' : undefined }, 'Réponse enregistrée')}>Simuler</button>
                    </div>
                  )}
                </div>
                <span className={`badge ${c}`}>{l}</span>
                {t.status === 'accord' && <button className="btn primary small" disabled={busy} onClick={() => post(`/api/orientation/targets/${t.id}/confirm`, {}, 'Admission confirmée : date de sortie mise à jour, autres demandes retirées')}>Confirmer</button>}
              </div>
            );
          })}
        </>
      )}

      {['brouillon', 'envoyee'].includes(o.status) && o.medicalSigned && o.socialSigned && (
        <>
          <h3 className="small" style={{ margin: '16px 0 8px' }}>Envoyer via ViaTrajectoire</h3>
          <div className="stack" style={{ gap: 2 }}>
            {o.directory.filter((d: string) => !targeted.has(d)).map((d: string) => (
              <label key={d} className="check"><input type="checkbox" checked={pick.includes(d)} disabled={!pick.includes(d) && active + pick.length >= o.maxParallel} onChange={(x) => setPick(x.target.checked ? [...pick, d] : pick.filter((y) => y !== d))} />{d}</label>
            ))}
          </div>
          <button className="btn primary block" style={{ marginTop: 8 }} disabled={busy || !pick.length} onClick={() => run(async () => { const r = await api<any>(`/api/orientation/${o.id}/send`, 'POST', { establishments: pick }); toast(`Demande envoyée à ${r.sent} établissement(s)`); setPick([]); onChange(); })}><Icon name="send" size={18} />Envoyer ({pick.length})</button>
        </>
      )}
      {['brouillon', 'envoyee'].includes(o.status) && <button className="btn ghost small" style={{ marginTop: 10 }} disabled={busy} onClick={() => post(`/api/orientation/${o.id}/cancel`, {}, 'Demande annulée')}>Annuler la demande</button>}
    </Card>
  );
}

function HomeChecklist({ me, encId, checklist, meta, fit, onChange }: { me: Me; encId: string; checklist: any; meta: any; fit: boolean; onChange: () => void }) {
  const { busy, run } = useBusy();
  const [edit, setEdit] = useState<Record<string, { contact: string; date: string }>>({});
  const writer = can(me, 'orientation.checklist');
  const save = (key: string, status: string) => run(async () => {
    const ed = edit[key] ?? { contact: checklist.items.find((i: any) => i.key === key)?.contact ?? '', date: '' };
    await api(`/api/encounters/${encId}/checklist`, 'POST', { key, status, contact: ed.contact || undefined, date: ed.date || undefined });
    toast('Retour à domicile : élément mis à jour'); onChange();
  });
  return (
    <Card title="Retour à domicile" icon="home" actions={checklist.ready ? <span className="badge ok">prêt</span> : checklist.pending ? <span className="badge warn">{checklist.pending} en cours</span> : null}>
      {fit && checklist.pending > 0 && <div className="alert warn"><Icon name="clock" size={18} /><div className="small">Patient médicalement sortant : chaque jour d'attente est compté avec le motif « aides à domicile ».</div></div>}
      {checklist.items.map((i: any) => (
        <div key={i.key} className="task" style={{ alignItems: 'center' }}>
          <div className="body">
            <div className="t small">{i.label}</div>
            {(i.contact || i.note || i.date) && <div className="detail">{[i.contact, i.date && `le ${fmtDate(i.date)}`, i.note].filter(Boolean).join(' · ')}</div>}
            {writer && ['a_faire', 'demande'].includes(i.status) && <input className="small" style={{ marginTop: 6 }} placeholder="Prestataire, contact…" defaultValue={i.contact ?? ''} onChange={(x) => setEdit({ ...edit, [i.key]: { ...(edit[i.key] ?? { date: '' }), contact: x.target.value } })} />}
          </div>
          {writer ? (
            <select className="small-select" value={i.status} disabled={busy} onChange={(x) => save(i.key, x.target.value)}>
              {Object.entries(meta.homeStatus as Record<string, string>).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          ) : <span className="badge">{meta.homeStatus[i.status]}</span>}
        </div>
      ))}
    </Card>
  );
}

/* ---------------- ED discharge pack and transport (Sortie tab) ---------------- */

const PACK_STATUS: Record<string, [string, string]> = { pret: ['prêt', 'ok'], a_valider: ['à valider', 'warn'], manquant: ['à faire', 'danger'] };

export function EdPackCard({ data }: { data: any }) {
  const p = useApi<any>(`/api/encounters/${data.encounter.id}/ed-pack`);
  if (!p.data || !p.data.planned) return null;
  return (
    <Card title={data.encounter.kind === 'urgence' ? 'Pack de sortie des urgences' : 'Dossier de sortie'} icon="tasks" actions={p.data.ready ? <span className="badge ok">complet</span> : <span className="badge warn">à compléter</span>}>
      {p.data.items.map((i: any) => {
        const [l, c] = PACK_STATUS[i.status];
        return <ListItem key={i.key} icon={i.status === 'pret' ? 'check' : 'file'} title={i.label} meta={<span className={`badge ${c}`}>{l}</span>} href={i.docId ? `#/documents/${i.docId}` : i.key === 'rpu' ? `#/sejours/${data.encounter.id}?tab=rpu` : undefined} />;
      })}
      <div className="row" style={{ gap: 6, marginTop: 10 }}>{p.data.completeness.map((c: any) => <span key={c.label} className={`badge ${c.ok ? 'ok' : 'warn'}`}><Icon name={c.ok ? 'check' : 'alert'} size={13} />{c.label}</span>)}</div>
      {!p.data.gpMssante && <p className="xs muted" style={{ marginTop: 8 }}>Pas d'adresse MSSanté du médecin traitant : la lettre sera remise au patient (un seul canal, pas de double envoi).</p>}
    </Card>
  );
}

const T_STATUS: Record<string, string> = { prescrite: 'warn', commandee: 'info', acceptee: 'brand', pris_en_charge: 'ok', annulee: '' };

export function TransportCard({ me, data }: { me: Me; data: any }) {
  const e = data.encounter;
  const list = useApi<any[]>(`/api/encounters/${e.id}/transports`);
  const [f, setF] = useState({ mode: 'vsl', seated: true, reason: '' });
  const { busy, run } = useBusy();
  const active = (list.data ?? []).find((t) => !['annulee', 'pris_en_charge'].includes(t.status));
  return (
    <Card title="Transport" icon="truck">
      {(list.data ?? []).map((t) => <TransportRow key={t.id} t={t} me={me} onChange={() => void list.reload()} />)}
      {!active && can(me, 'transport.prescribe') && e.status !== 'sorti' && (
        <>
          <p className="small muted">Prescription électronique : votre identifiant RPPS est repris de votre identification (jamais saisi). La commande est ensuite passée sur la plateforme, sans appels.</p>
          <div className="form">
            <Field label="Mode"><select value={f.mode} onChange={(x) => setF({ ...f, mode: x.target.value })}><option value="vsl">VSL</option><option value="taxi_conventionne">Taxi conventionné</option><option value="ambulance">Ambulance</option></select></Field>
            <Field label="Justification"><input value={f.reason} onChange={(x) => setF({ ...f, reason: x.target.value })} /></Field>
            <label className="check"><input type="checkbox" checked={f.seated} onChange={(x) => setF({ ...f, seated: x.target.checked })} />Position assise</label>
          </div>
          <button className="btn primary block" style={{ marginTop: 10 }} disabled={busy} onClick={() => run(async () => { await api(`/api/encounters/${e.id}/transports`, 'POST', f); toast('Transport prescrit (e-prescription) : le secrétariat est prévenu'); await list.reload(); })}><Icon name="send" size={18} />Prescrire le transport</button>
        </>
      )}
      {!list.data?.length && !can(me, 'transport.prescribe') && <Empty>Aucun transport.</Empty>}
    </Card>
  );
}

function TransportRow({ t, me, onChange }: { t: any; me: Me; onChange: () => void }) {
  const { busy, run } = useBusy();
  const act = (path: string, msg: string, body: unknown = {}) => run(async () => { await api(`/api/transports/${t.id}/${path}`, 'POST', body); toast(msg); onChange(); });
  const orderer = can(me, 'transport.order');
  const steps: [string, string | null][] = [['Prescrit', t.prescribedAt], ['Commandé', t.orderedAt], ['Accepté', t.acceptedAt], ['Patient prêt', t.readyAt], ['Pris en charge', t.pickupAt]];
  return (
    <div className="task" style={{ flexWrap: 'wrap' }}>
      <span className="li-ic" style={{ width: 36, height: 36 }}><Icon name="truck" size={17} /></span>
      <div className="body" style={{ minWidth: 220 }}>
        <div className="row" style={{ gap: 6 }}><span className="t">{t.patientName}</span><span className={`badge ${T_STATUS[t.status]}`}>{t.statusLabel}</span></div>
        <div className="detail">{t.modeLabel}{t.carrier ? ` · ${t.carrier}` : ''} · prescrit par {t.prescriber} (RPPS {t.rpps}){t.wantedAt ? ` · souhaité ${fmtDateTime(t.wantedAt)}` : ''}</div>
        <div className="row" style={{ gap: 4, marginTop: 6 }}>{steps.map(([l, at]) => <span key={l} className={`badge ${at ? 'ok' : ''}`} title={at ? fmtDateTime(at) : ''}>{l}{at ? ` ${fmtTime(at)}` : ''}</span>)}</div>
        {t.promisedAt && <div className="xs muted" style={{ marginTop: 4 }}>Prise en charge promise à {fmtTime(t.promisedAt)}{t.lateMin !== null ? ` · ${t.lateMin > 0 ? `${t.lateMin} min de retard` : 'à l\'heure'}` : ''}{t.waitingSinceReady ? ` · patient prêt depuis ${t.waitingSinceReady} min (lit occupé)` : ''}</div>}
      </div>
      <div className="row" style={{ gap: 6 }}>
        {t.status === 'prescrite' && orderer && <button className="btn primary small" disabled={busy} onClick={() => act('order', 'Commande transmise au transporteur désigné à tour de rôle')}>Commander</button>}
        {t.status === 'commandee' && orderer && <button className="btn ghost small" disabled={busy} onClick={() => act('accept', 'Démo : acceptation du transporteur', { promisedAt: new Date(Date.now() + 45 * 60000).toISOString() })}>Démo : accepté</button>}
        {['commandee', 'acceptee'].includes(t.status) && !t.readyAt && <button className="btn small" disabled={busy} onClick={() => act('ready', 'Patient prêt : horodaté')}>Patient prêt</button>}
        {t.status === 'acceptee' && <button className="btn soft small" disabled={busy} onClick={() => act('pickup', 'Prise en charge horodatée')}>Pris en charge</button>}
        {!['annulee', 'pris_en_charge'].includes(t.status) && <button className="iconbtn" disabled={busy} onClick={() => act('cancel', 'Transport annulé', { reason: 'Annulé par le service' })} aria-label="Annuler"><Icon name="close" size={18} /></button>}
      </div>
    </div>
  );
}

export function TransportsPage({ me }: { me: Me }) {
  const [all, setAll] = useState(false);
  const d = useApi<any>(`/api/transports${all ? '?all=1' : ''}`, [all]);
  const m = d.data?.metrics;
  return (
    <>
      <PageHeader title="Transports sanitaires" sub="Prescription électronique, commande sur la plateforme et attribution à tour de rôle : chaque étape est horodatée (délais et heures-lit perdues mesurés)." />
      {m && (
        <div className="stats">
          <Stat icon="truck" value={m.orders} label="transports sur 30 jours (100 % électroniques)" />
          <Stat icon="clock" value={m.medianOrderToAcceptMin !== null ? `${m.medianOrderToAcceptMin} min` : '—'} label="délai médian commande → acceptation" />
          <Stat icon="timer" tone={m.lateShare > 30 ? 'warn' : undefined} value={m.medianLateMin !== null ? `${m.medianLateMin} min` : '—'} label={`retard médian à la prise en charge (${pctTxt(m.lateShare)} > 15 min)`} />
          <Stat icon="bed" tone="danger" value={`${m.bedHoursLost} h`} label="heures-lit perdues à attendre le véhicule" />
        </div>
      )}
      <div className="tabs"><button className={!all ? 'on' : ''} onClick={() => setAll(false)}>En cours</button><button className={all ? 'on' : ''} onClick={() => setAll(true)}>Historique</button></div>
      <Card>{!d.data ? <Spinner /> : d.data.orders.length ? d.data.orders.map((t: any) => <TransportRow key={t.id} t={t} me={me} onChange={() => void d.reload()} />) : <Empty icon="truck">Aucun transport en cours.</Empty>}</Card>
      {m?.byCarrier.length > 0 && <Card title="Répartition entre transporteurs (neutralité)" icon="chart">{m.byCarrier.map((c: any) => <ListItem key={c.carrier} icon="truck" title={c.carrier} meta={<b>{c.n}</b>} />)}</Card>}
    </>
  );
}

/* ---------------- Theatre ---------------- */

const CASE_STATUS: Record<string, [string, string]> = { demande: ['Demande', 'info'], programmee: ['Programmée', 'brand'], realisee: ['Réalisée', 'ok'], annulee: ['Annulée', 'danger'], reprogrammee: ['Reprogrammée', 'warn'] };

export function BlocPage({ me }: { me: Me }) {
  const meta = useApi<any>('/api/theatre/meta');
  const [tab, setTab] = useState('programme');
  const [dayISO, setDay] = useState(todayISO());
  const prog = useApi<any[]>(`/api/theatre/programme?from=${todayISO()}&days=7`);
  const reqs = useApi<any[]>('/api/theatre/requests');
  const ind = useApi<any>(tab === 'indicateurs' ? '/api/theatre/indicators' : null, [tab]);
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const reload = () => { void prog.reload(); void reqs.reload(); };
  const days = Array.from({ length: 7 }, (_, i) => addDays(todayISO(), i));
  const dayCases = (prog.data ?? []).filter((c) => c.plannedDay === dayISO);
  return (
    <>
      <PageHeader title="Bloc opératoire" sub="Programmation, reprogrammation par clonage (rien n'est perdu), rappels patients J-3 / J-1 et indicateurs calculés depuis les horodatages."
        actions={can(me, 'theatre.request') && <button className="btn primary" onClick={() => setCreating(true)}><Icon name="plus" size={18} />Demande de programmation</button>} />
      <div className="tabs">
        <button className={tab === 'programme' ? 'on' : ''} onClick={() => setTab('programme')}><Icon name="calendar" size={16} />Programme</button>
        <button className={tab === 'demandes' ? 'on' : ''} onClick={() => setTab('demandes')}><Icon name="list" size={16} />Demandes et annulations {reqs.data ? `(${reqs.data.filter((r) => r.status !== 'reprogrammee').length})` : ''}</button>
        <button className={tab === 'indicateurs' ? 'on' : ''} onClick={() => setTab('indicateurs')}><Icon name="chart" size={16} />Indicateurs</button>
      </div>
      {tab === 'programme' && (
        <>
          <div className="tabs">{days.map((d) => <button key={d} className={d === dayISO ? 'on' : ''} onClick={() => setDay(d)}>{frDay(d)} <span className="badge">{(prog.data ?? []).filter((c) => c.plannedDay === d).length}</span></button>)}</div>
          {!prog.data ? <Spinner /> : (
            <div className="grid3">
              {(meta.data?.rooms ?? []).map((room: string) => {
                const cs = dayCases.filter((c) => c.room === room);
                return (
                  <Card key={room} title={room} icon="scissors">
                    {cs.length ? cs.map((c) => <CaseRow key={c.id} c={c} onOpen={() => setOpen(c.id)} />) : <Empty>Aucune intervention.</Empty>}
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
      {tab === 'demandes' && <Card>{!reqs.data ? <Spinner /> : reqs.data.length ? reqs.data.map((c) => <CaseRow key={c.id} c={c} onOpen={() => setOpen(c.id)} withDay />) : <Empty>Aucune demande.</Empty>}</Card>}
      {tab === 'indicateurs' && (ind.data ? <TheatreIndicators d={ind.data} /> : <Spinner />)}
      {open && meta.data && <CaseModal id={open} me={me} meta={meta.data} onClose={() => setOpen(null)} onChange={reload} onOpen={setOpen} />}
      {creating && meta.data && <NewCaseModal meta={meta.data} onClose={() => setCreating(false)} onDone={(id) => { setCreating(false); reload(); setOpen(id); setTab('demandes'); }} />}
    </>
  );
}

function CaseRow({ c, onOpen, withDay }: { c: any; onOpen: () => void; withDay?: boolean }) {
  const [l, tone] = CASE_STATUS[c.status] ?? [c.status, ''];
  const missing = c.readiness.filter((r: any) => !r.ok).length;
  return (
    <div className="task" role="button" tabIndex={0} style={{ cursor: 'pointer' }} onClick={onOpen} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div style={{ minWidth: 48 }}><b className="small">{c.plannedStart ? fmtTime(c.plannedStart) : '—'}</b><div className="xs muted">{c.durationMin} min</div></div>
      <div className="body">
        <div className="t">{c.patientName}</div>
        <div className="detail">{c.procedure} · <b>{c.sideLabel}</b>{c.ambulatory ? ' · ambulatoire' : ''}{withDay && c.plannedDay ? ` · ${frDay(c.plannedDay)}${c.room ? `, ${c.room}` : ''}` : ''}</div>
        <div className="row" style={{ gap: 4, marginTop: 4 }}>
          <span className={`badge ${tone}`}>{l}</span>
          {c.onHold && <span className="badge warn"><Icon name="clock" size={13} />en attente de résultat</span>}
          {c.clonedFrom && <span className="badge accent">reprogrammée</span>}
          {['demande', 'programmee'].includes(c.status) && <span className={`badge ${missing ? 'warn' : 'ok'}`}>{missing ? `${missing} point(s) à préparer` : 'prête'}</span>}
          {c.status === 'annulee' && c.cancelReason && <span className="badge danger">{c.cancelReason}</span>}
          {c.status === 'realisee' && !c.reportSignedAt && <span className="badge warn">CRO à signer</span>}
        </div>
      </div>
      <Icon name="chevronRight" size={18} className="chev" />
    </div>
  );
}

function CaseModal({ id, me, meta, onClose, onChange, onOpen }: { id: string; me: Me; meta: any; onClose: () => void; onChange: () => void; onOpen: (id: string) => void }) {
  const c = useApi<any>(`/api/theatre/cases/${id}`);
  const [slot, setSlot] = useState({ room: meta.rooms[0], day: addDays(todayISO(), 7), start: '08:30', reason: 'materiel' });
  const [hold, setHold] = useState('');
  const { busy, run } = useBusy();
  if (!c.data) return <Modal title="Intervention" onClose={onClose}><Spinner /></Modal>;
  const x = c.data;
  const programmer = can(me, 'theatre.program') || can(me, 'theatre.request');
  const act = (path: string, body: unknown, msg: string) => run(async () => { const r = await api<any>(`/api/theatre/cases/${id}/${path}`, 'POST', body); toast(msg); onChange(); if (path === 'reprogram' && r.result?.id) onOpen(r.result.id); else await c.reload(); return r; });
  const [l, tone] = CASE_STATUS[x.status] ?? [x.status, ''];
  const slotFields = (
    <div className="form">
      <Field label="Salle"><select value={slot.room} onChange={(e) => setSlot({ ...slot, room: e.target.value })}>{meta.rooms.map((r: string) => <option key={r}>{r}</option>)}</select></Field>
      <Field label="Date"><input type="date" min={todayISO()} value={slot.day} onChange={(e) => setSlot({ ...slot, day: e.target.value })} /></Field>
      <Field label="Heure"><input type="time" value={slot.start} onChange={(e) => setSlot({ ...slot, start: e.target.value })} /></Field>
    </div>
  );
  return (
    <Modal title={x.patientName} onClose={onClose}>
      <div className="row" style={{ gap: 6, marginBottom: 10 }}><span className={`badge ${tone}`}>{l}</span>{x.clonedFrom && <span className="badge accent">clonée d'une programmation annulée</span>}{x.ambulatory && <span className="badge">ambulatoire</span>}</div>
      <dl className="kv">
        <dt>Intervention</dt><dd><b>{x.procedure}</b> — côté <b>{x.sideLabel}</b></dd>
        <dt>Opérateur</dt><dd>Dr {x.surgeon} · {x.durationMin} min</dd>
        {x.plannedStart && <><dt>Programmation</dt><dd>{frDay(x.plannedDay)} à {fmtTime(x.plannedStart)} · {x.room}</dd></>}
        {x.material.length > 0 && <><dt>Matériel</dt><dd>{x.material.map((m: any) => `${m.label}${m.loaned ? ' (prêt)' : ''}`).join(' ; ')}</dd></>}
        {x.anticoag && <><dt>Anticoagulant</dt><dd>{x.anticoag.drug} : arrêt {x.anticoag.stopDaysBefore} j avant — {x.anticoag.instruction}</dd></>}
        {x.cancelReason && <><dt>Annulation</dt><dd>{x.cancelReason} · {fmtDateTime(x.cancelledAt)}</dd></>}
      </dl>
      {x.readiness.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <b className="small">Préparation</b>
          {x.readiness.map((r: any) => <div key={r.key} className="row small" style={{ gap: 8, marginTop: 4 }}><Icon name={r.ok ? 'check' : 'alert'} size={16} className={r.ok ? '' : 'txt-danger'} />{r.label}</div>)}
        </div>
      )}
      {x.messages.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <b className="small">Rappels patient (texte validé par l'équipe d'anesthésie)</b>
          {x.messages.filter((m: any) => m.status !== 'annule').map((m: any) => (
            <div key={m.id} className="task">
              <div className="body"><div className="t small">{m.kind} · {m.status === 'planifie' ? `prévu ${fmtDateTime(m.dueAt)}` : m.status === 'lu' ? `lu ${fmtDateTime(m.acknowledgedAt)}` : `envoyé ${fmtDateTime(m.sentAt)}, non lu`}</div><div className="detail">{m.text}</div></div>
              {m.status === 'envoye' && <button className="btn ghost small" disabled={busy} onClick={() => run(async () => { await api(`/api/theatre/messages/${m.id}/ack`, 'POST', {}); toast('Démo : le patient a répondu OK'); await c.reload(); })}>Démo : patient répond OK</button>}
            </div>
          ))}
        </div>
      )}
      {x.status === 'programmee' && (
        <div className="row" style={{ gap: 6, marginTop: 12 }}>
          {me.role === 'medecin' && me.unit === 'BLOC' && !x.anaesthValidated && <button className="btn soft small" disabled={busy} onClick={() => act('anaesthesia', {}, 'Dossier d\'anesthésie validé')}>Valider l'anesthésie</button>}
          {can(me, 'theatre.program') && x.material.some((m: any) => m.loaned) && (['ordered', 'd7', 'd2'] as const).map((s) => <button key={s} className="btn ghost small" disabled={busy} onClick={() => act('material', { step: s }, 'Matériel : étape enregistrée')}>{{ ordered: 'Matériel commandé', d7: 'Vérif. J-7', d2: 'Vérif. J-2' }[s]}</button>)}
          {(me.unit === 'BLOC' || can(me, 'theatre.program')) && x.plannedDay === todayISO() && (['in_room', 'incision', 'end', 'out_room'] as const).map((s) => {
            const done = x.times[{ in_room: 'inRoom', incision: 'incision', end: 'end', out_room: 'outRoom' }[s]];
            return <button key={s} className={`btn small ${done ? 'ghost' : 'soft'}`} disabled={busy || Boolean(done)} onClick={() => act('time', { step: s }, 'Horodaté')}>{{ in_room: 'Entrée salle', incision: 'Incision', end: 'Fin', out_room: 'Sortie salle' }[s]}{done ? ` ${fmtTime(done)}` : ''}</button>;
          })}
        </div>
      )}
      {x.status === 'realisee' && !x.reportSignedAt && me.id === x.surgeonId && <button className="btn primary block" style={{ marginTop: 12 }} disabled={busy} onClick={() => act('report', {}, 'Compte rendu opératoire signé : le séjour peut être codé')}>Signer le compte rendu opératoire</button>}
      {programmer && x.status === 'demande' && (
        <>
          <h3 className="small" style={{ margin: '16px 0 8px' }}>Programmer</h3>
          {x.onHold ? (
            <div className="alert warn"><Icon name="clock" size={18} /><div>En attente : {x.waitingFor}. <button className="btn ghost small" disabled={busy} onClick={() => act('hold', { waitingFor: null }, 'Attente levée')}>Résultat reçu, lever l'attente</button></div></div>
          ) : (
            <>
              {slotFields}
              <button className="btn primary block" style={{ marginTop: 10 }} disabled={busy} onClick={() => act('program', { room: slot.room, day: slot.day, start: slot.start }, 'Programmée : matériel, anesthésie et rappels patient déclenchés')}>Programmer</button>
              <div className="row" style={{ gap: 6, marginTop: 10 }}>
                <input placeholder="Mettre en attente d'un résultat (ex. IRM)…" value={hold} onChange={(e) => setHold(e.target.value)} style={{ flex: 1 }} />
                <button className="btn small" disabled={busy || !hold.trim()} onClick={() => act('hold', { waitingFor: hold }, 'Dossier mis en attente')}>En attente</button>
              </div>
            </>
          )}
        </>
      )}
      {programmer && ['programmee', 'annulee'].includes(x.status) && (
        <>
          <h3 className="small" style={{ margin: '16px 0 8px' }}>Reprogrammer (nouvelle programmation clonée)</h3>
          {slotFields}
          {x.status === 'programmee' && <Field label="Motif"><select value={slot.reason} onChange={(e) => setSlot({ ...slot, reason: e.target.value })}>{Object.entries(meta.cancelReasons as Record<string, string>).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>}
          <button className="btn primary block" style={{ marginTop: 10 }} disabled={busy} onClick={() => act('reprogram', slot, 'Reprogrammée : matériel recommandé, anesthésie à revalider, patient prévenu')}>Reprogrammer</button>
        </>
      )}
      {programmer && ['demande', 'programmee'].includes(x.status) && (
        <div className="row" style={{ gap: 6, marginTop: 12 }}>
          <select className="small-select" value={slot.reason} onChange={(e) => setSlot({ ...slot, reason: e.target.value })}>{Object.entries(meta.cancelReasons as Record<string, string>).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <button className="btn ghost small" disabled={busy} onClick={() => act('cancel', { reason: slot.reason }, 'Annulée : une tâche rappellera de reprogrammer sous 48 h')}>Annuler l'intervention</button>
        </div>
      )}
    </Modal>
  );
}

function NewCaseModal({ meta, onClose, onDone }: { meta: any; onClose: () => void; onDone: (id: string) => void }) {
  const [q, setQ] = useState('');
  const found = useApi<any[]>(q.trim().length >= 2 ? `/api/patients?name=${encodeURIComponent(q.trim())}` : null, [q]);
  const [patient, setPatient] = useState<any>(null);
  const [f, setF] = useState({ procedure: '', side: '', durationMin: '60', ambulatory: false, material: '', loaned: false, drug: '', stopDays: '2', instruction: '' });
  const { busy, run } = useBusy();
  const save = () => run(async () => {
    const r = await api<any>('/api/theatre/cases', 'POST', {
      patientId: patient.id, encounterId: patient.activeEncounter?.id ?? null, procedure: f.procedure, side: f.side, durationMin: Number(f.durationMin), ambulatory: f.ambulatory,
      material: f.material.trim() ? [{ label: f.material.trim(), loaned: f.loaned }] : [], anticoag: f.drug.trim() ? { drug: f.drug.trim(), stopDaysBefore: Number(f.stopDays), instruction: f.instruction || `arrêt ${f.stopDays} jours avant l'intervention` } : null,
    });
    toast('Demande enregistrée'); onDone(r.id);
  });
  return (
    <Modal title="Demande de programmation" onClose={onClose}>
      {!patient ? (
        <>
          <div className="searchbar"><Icon name="search" size={18} /><input autoFocus placeholder="Nom du patient…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="list">{(found.data ?? []).map((p) => <ListItem key={p.id} avatar={p.name} title={p.name} sub={`${fmtDate(p.birthDate)} · ${p.ipp}`} onClick={() => setPatient(p)} />)}</div>
        </>
      ) : (
        <>
          <ListItem avatar={patient.name} title={patient.name} sub={`${fmtDate(patient.birthDate)} · ${patient.ipp}`} meta={<button className="btn ghost small" onClick={() => setPatient(null)}>Changer</button>} />
          <div className="form" style={{ marginTop: 10 }}>
            <Field label="Intervention" wide><input value={f.procedure} onChange={(e) => setF({ ...f, procedure: e.target.value })} placeholder="Libellé exact (repris tel quel en cas de reprogrammation)" /></Field>
            <Field label="Côté (obligatoire)"><select value={f.side} onChange={(e) => setF({ ...f, side: e.target.value })}><option value="">Choisir…</option>{Object.entries(meta.sides as Record<string, string>).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Durée (min)"><input type="number" inputMode="numeric" value={f.durationMin} onChange={(e) => setF({ ...f, durationMin: e.target.value })} /></Field>
            <label className="check"><input type="checkbox" checked={f.ambulatory} onChange={(e) => setF({ ...f, ambulatory: e.target.checked })} />Ambulatoire</label>
            <Field label="Matériel spécifique"><input value={f.material} onChange={(e) => setF({ ...f, material: e.target.value })} /></Field>
            <label className="check"><input type="checkbox" checked={f.loaned} onChange={(e) => setF({ ...f, loaned: e.target.checked })} />Matériel en prêt (commande, J-7, J-2)</label>
            <Field label="Anticoagulant à arrêter"><input value={f.drug} onChange={(e) => setF({ ...f, drug: e.target.value })} placeholder="Aucun" /></Field>
            {f.drug && <Field label="Arrêt (jours avant)"><input type="number" value={f.stopDays} onChange={(e) => setF({ ...f, stopDays: e.target.value })} /></Field>}
          </div>
          <button className="btn primary block" style={{ marginTop: 14 }} disabled={busy || !f.procedure.trim() || !f.side} onClick={save}>Enregistrer la demande</button>
        </>
      )}
    </Modal>
  );
}

function TheatreIndicators({ d }: { d: any }) {
  return (
    <>
      <div className="stats">
        <Stat icon="chart" tone={d.occupancyRate < d.occupancyTarget ? 'warn' : 'ok'} value={pctTxt(d.occupancyRate)} label={`taux d'occupation des vacations (cible ${d.occupancyTarget} %)`} />
        <Stat icon="clock" tone={d.lateStartRate > 20 ? 'warn' : undefined} value={pctTxt(d.lateStartRate)} label="démarrages tardifs (> 15 min)" />
        <Stat icon="alert" tone={d.overrunRate > 10 ? 'danger' : undefined} value={pctTxt(d.overrunRate)} label="vacations en débordement" />
        <Stat icon="timer" value={pctTxt(d.earlyFinishRate)} label="fins précoces (> 1 h avant la fin)" />
        <Stat icon="close" tone="danger" value={pctTxt(d.cancellationRate)} label="interventions annulées" />
        <Stat icon="refresh" value={d.reprogrammings} label="reprogrammations par clonage" />
      </div>
      <Card title="Annulations par motif" icon="list">{d.cancellations.length ? d.cancellations.map((c: any) => <ListItem key={c.reason} icon="close" title={c.label} meta={<b>{c.n}</b>} />) : <Empty>Aucune annulation.</Empty>}</Card>
      <p className="xs muted">{d.operations} interventions sur {d.sessions} vacations depuis le {fmtDate(d.period.from)}, calculées depuis les horodatages d'entrée et de sortie de salle : aucune saisie manuelle.</p>
    </>
  );
}

/* ---------------- RPU (encounter tab) and ED tension ---------------- */

export function RpuTab({ me, data }: { me: Me; data: any }) {
  const e = data.encounter;
  const r = useApi<any>(`/api/encounters/${e.id}/rpu`);
  const meta = useApi<any>('/api/rpu/meta');
  const { busy, run } = useBusy();
  const [xml, setXml] = useState(false);
  if (!r.data || !meta.data) return <Spinner />;
  const x = r.data;
  const draft = x.status === 'brouillon';
  const writer = can(me, 'rpu.write') && draft;
  const save = (patch: Record<string, unknown>) => run(async () => { const n = await api<any>(`/api/encounters/${e.id}/rpu`, 'POST', patch); r.setData({ ...r.data, ...n }); toast('RPU enregistré'); });
  const d = x.derived;
  const row = (l: string, v: unknown) => <><dt>{l}</dt><dd>{v === null || v === undefined || v === '' ? <span className="muted">—</span> : String(v)}</dd></>;
  return (
    <div className="grid2">
      <div>
        <Card title="Codage médical (une seule saisie)" icon="list" actions={<span className={`badge ${x.status === 'brouillon' ? 'warn' : 'ok'}`}>{x.status}</span>}>
          <div className="form">
            <Field label="Motif de recours (thésaurus)" wide>
              <select disabled={!writer || busy} value={x.coded.motif ?? ''} onChange={(ev) => save({ motif: ev.target.value || null })}>
                <option value="">{x.suggestedMotif ? `Suggestion d'après « ${e.data.reason} » : ${x.suggestedMotif}` : 'Choisir…'}</option>
                {meta.data.motifs.map((m: any) => <option key={m.code} value={m.code}>{m.code} — {m.label}</option>)}
              </select>
            </Field>
            {x.suggestedMotif && writer && <button className="btn ghost small" disabled={busy} onClick={() => save({ motif: x.suggestedMotif })}>Accepter la suggestion {x.suggestedMotif}</button>}
            <Field label="Gravité CCMU (cotation médicale)" wide>
              <select disabled={!writer || busy || me.role !== 'medecin'} value={x.coded.ccmu ?? ''} onChange={(ev) => save({ ccmu: ev.target.value || null })}>
                <option value="">Choisir…</option>{Object.entries(meta.data.ccmu as Record<string, string>).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Diagnostic principal (CIM-10)" wide>
              <select disabled={!writer || busy} value={x.coded.dp ?? ''} onChange={(ev) => save({ dp: ev.target.value || null })}>
                <option value="">Choisir…</option>{meta.data.diagnoses.map((m: any) => <option key={m.code} value={m.code}>{m.code} — {m.label}</option>)}
              </select>
            </Field>
          </div>
          <p className="xs muted" style={{ marginTop: 8 }}>Tri FRENCH : {x.triageLevel ?? '—'} (infirmier). La CCMU reste une cotation médicale distincte ; aucune valeur n'est proposée par la machine.</p>
        </Card>
        <Card title="Contrôles de cohérence" icon="shield">
          {x.checks.length ? x.checks.map((c: any, i: number) => <div key={i} className={`alert ${c.level === 'bloquant' ? 'danger' : 'warn'}`}><Icon name="alert" size={18} /><div className="small">{c.message}</div></div>) : <div className="alert ok"><Icon name="check" size={18} />RPU complet et cohérent.</div>}
          {can(me, 'rpu.validate') && draft && <button className="btn primary block" disabled={busy || !x.complete || !d.sortie} onClick={() => run(async () => { await api(`/api/encounters/${e.id}/rpu/validate`, 'POST', {}); toast('RPU validé par le DIM'); await r.reload(); })}><Icon name="check" size={18} />Valider (DIM)</button>}
        </Card>
      </div>
      <div>
        <Card title="Déduit du dossier (jamais ressaisi)" icon="zap">
          <dl className="kv">
            {row('Entrée', fmtDateTime(d.entree))}{row('Mode de transport', `${d.transport} (prise en charge ${d.transportPec})`)}{row('Sortie', d.sortie ? fmtDateTime(d.sortie) : 'passage en cours')}
            {row('Mode de sortie', d.modeSortie && { '6': '6 — mutation', '7': '7 — transfert', '8': '8 — domicile', '9': '9 — décès' }[d.modeSortie as '6'])}{row('Destination', d.destination)}{row('Orientation', d.orient)}
            {row('Code postal', d.cp)}{row('FINESS', d.finess)}
          </dl>
        </Card>
        <Card title="Facturation du passage" icon="euro">
          <dl className="kv">{row('Forfait patient urgences (FPU)', x.billing.fpu === null ? 'passage en cours' : x.billing.fpu ? `${String(x.billing.fpu).replace('.', ',')} €` : 'non applicable')}{row('Prise en charge', x.billing.payer)}</dl>
          <p className="xs muted">Règles simplifiées (montants 2024 paramétrables) : à vérifier par le service facturation avant tout usage réel.</p>
        </Card>
        <button className="btn ghost small" onClick={() => setXml(!xml)}><Icon name="file" size={16} />{xml ? 'Masquer' : 'Voir'} l'extraction RPU (format OSCOUR)</button>
        {xml && <pre className="mono" style={{ whiteSpace: 'pre-wrap', background: '#0b1424', color: '#c7f9ee', padding: 12, borderRadius: 12, fontSize: 12 }}>{x.xml}</pre>}
      </div>
    </div>
  );
}

export function TensionCard({ me }: { me: Me }) {
  const t = useApi<any>(can(me, 'bed.read') ? '/api/ed/tension' : null);
  const { busy, run } = useBusy();
  if (!t.data) return null;
  const canPublish = can(me, 'bed.manage') || (me.unit === 'URG' && me.role === 'medecin');
  return (
    <Card title="Tension aux urgences (calculée en direct)" icon="activity" actions={canPublish && <button className="btn soft small" disabled={busy} onClick={() => run(async () => { await api('/api/ed/tension/publish', 'POST', {}); toast('Déclaration de tension transmise (ROR / ARS), sans tableau à remplir'); })}><Icon name="send" size={15} />Transmettre</button>}>
      <div className="row" style={{ gap: 6 }}>
        <span className="badge">{t.data.present} présents</span><span className="badge warn">{t.data.waitingTriage} à trier</span><span className={`badge ${t.data.over4h ? 'danger' : ''}`}>{t.data.over4h} &gt; 4 h</span>
        <span className="badge info">{t.data.waitingBed} en attente de lit</span><span className="badge">{t.data.onStretcher} sur brancard</span>{t.data.stretcherNight > 0 && <span className="badge danger">{t.data.stretcherNight} nuit(s) sur brancard</span>}
      </div>
    </Card>
  );
}

/* ---------------- DIM: coding and RPU ---------------- */

const COD_STATUS: Record<string, [string, string]> = { code: ['Codé', 'ok'], pret: ['Prêt à coder', 'brand'], incomplet: ['Bloqué', 'danger'], en_cours: ['Séjour en cours', ''] };

export function DimPage({ me }: { me: Me }) {
  const [tab, setTab] = useState('codage');
  const c = useApi<any>(tab === 'codage' ? '/api/coding' : null, [tab]);
  const r = useApi<any>(tab === 'rpu' ? '/api/rpu' : null, [tab]);
  const [open, setOpen] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const [filter, setFilter] = useState('a_traiter');
  const rows = (c.data?.worklist ?? []).filter((x: any) => filter === 'tous' || (filter === 'a_traiter' ? ['pret', 'incomplet'].includes(x.status) : x.status === filter));
  return (
    <>
      <PageHeader title="Codage et RPU" sub="Ce qui bloque le codage est visible séjour par séjour ; chaque code est relié à une preuve du dossier. Aucun code proposé par l'IA." />
      <div className="tabs"><button className={tab === 'codage' ? 'on' : ''} onClick={() => setTab('codage')}><Icon name="list" size={16} />Codage PMSI</button><button className={tab === 'rpu' ? 'on' : ''} onClick={() => setTab('rpu')}><Icon name="siren" size={16} />RPU des urgences</button></div>
      {tab === 'codage' && (!c.data ? <Spinner /> : (
        <>
          <div className="stats">
            <Stat icon="door" value={c.data.month.discharged} label={`sorties du mois (${c.data.month.month})`} />
            <Stat icon="check" tone="ok" value={c.data.month.coded} label="séjours codés" />
            <Stat icon="alert" tone={c.data.month.blocked ? 'danger' : undefined} value={c.data.month.blocked} label="bloqués (compte rendu manquant)" />
            <Stat icon="chart" tone={(c.data.month.exhaustiveness ?? 0) < c.data.month.norm ? 'warn' : 'ok'} value={pctTxt(c.data.month.exhaustiveness)} label={`exhaustivité du mois (norme ${c.data.month.norm} %)`} />
          </div>
          <div className="tabs">{[['a_traiter', 'À traiter'], ['pret', 'Prêts'], ['incomplet', 'Bloqués'], ['code', 'Codés'], ['tous', 'Tous']].map(([k, l]) => <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>)}</div>
          <Card flush>
            <RTable rows={rows} rowKey={(x: any) => x.encounterId} onRow={(x: any) => x.status !== 'en_cours' && setOpen(x.encounterId)} empty="Rien à coder."
              cols={[
                { label: 'Patient', primary: true, render: (x: any) => <div><b>{x.patientName}</b><div className="xs muted">{x.ipp} · {x.unit}</div></div> },
                { label: 'Séjour', render: (x: any) => <span className="small">{fmtDate(x.arrivalAt)} → {x.dischargedAt ? fmtDate(x.dischargedAt) : 'en cours'}</span> },
                { label: 'Statut', render: (x: any) => { const [l, t] = COD_STATUS[x.status]; return <span className={`badge ${t}`}>{l}</span>; } },
                { label: 'Manque', render: (x: any) => <span className="small muted">{x.status === 'code' ? `DP ${x.coded?.dp.code}` : x.missing.join(' ; ') || '—'}</span> },
              ]} />
          </Card>
          {open && <CodingModal id={open} me={me} onClose={() => setOpen(null)} onDone={() => { setOpen(null); void c.reload(); }} />}
        </>
      ))}
      {tab === 'rpu' && (!r.data ? <Spinner /> : (
        <>
          <div className="stats">
            <Stat icon="siren" value={r.data.worklist.length} label="passages des 7 derniers jours" />
            <Stat icon="check" tone={r.data.exploitability.rate >= 90 ? 'ok' : 'warn'} value={pctTxt(r.data.exploitability.rate)} label="RPU exploitables (référence nationale 57 %)" />
          </div>
          <Card flush actions={null}>
            <RTable rows={r.data.worklist} rowKey={(x: any) => x.encounterId} onRow={(x: any) => go(`/sejours/${x.encounterId}?tab=rpu`)}
              cols={[
                { label: 'Patient', primary: true, render: (x: any) => <div><b>{x.patientName}</b><div className="xs muted">{x.reason}</div></div> },
                { label: 'Arrivée', render: (x: any) => <span className="small">{fmtDateTime(x.arrivalAt)}</span> },
                { label: 'RPU', render: (x: any) => <span className={`badge ${x.status === 'brouillon' ? (x.complete ? 'brand' : 'warn') : 'ok'}`}>{x.status === 'brouillon' ? (x.complete ? 'complet' : `${x.blocking} point(s) bloquant(s)`) : x.status}</span> },
                { label: 'FPU', render: (x: any) => <span className="small">{x.billing.fpu === null ? 'en cours' : x.billing.fpu ? `${String(x.billing.fpu).replace('.', ',')} €` : '—'}</span> },
              ]} />
          </Card>
          <button className="btn primary" disabled={busy} onClick={() => run(async () => { const x = await api<any>('/api/rpu/transmit', 'POST', {}); toast(x.transmitted ? `${x.transmitted} RPU transmis à l'observatoire régional` : 'Aucun RPU validé à transmettre'); await r.reload(); })}><Icon name="send" size={18} />Transmettre les RPU validés (OSCOUR)</button>
        </>
      ))}
    </>
  );
}

function CodingModal({ id, onClose, onDone }: { id: string; me: Me; onClose: () => void; onDone: () => void }) {
  const d = useApi<any>(`/api/coding/${id}`);
  const [dp, setDp] = useState('');
  const [dpSrc, setDpSrc] = useState<string[]>([]);
  const [act, setAct] = useState('');
  const [actSrc, setActSrc] = useState<string[]>([]);
  const { busy, run } = useBusy();
  if (!d.data) return <Modal title="Codage" onClose={onClose}><Spinner /></Modal>;
  const x = d.data;
  const src = (sel: string[], set: (v: string[]) => void, kinds: string[]) => (
    <div className="stack" style={{ gap: 0, marginTop: 6 }}>
      {x.evidence.filter((e: any) => kinds.includes(e.kind)).map((e: any) => <label key={e.id} className="check small"><input type="checkbox" checked={sel.includes(e.id)} onChange={(ev) => set(ev.target.checked ? [...sel, e.id] : sel.filter((s) => s !== e.id))} />{e.label} <span className="xs muted">({e.kind}, {fmtDate(e.at)})</span></label>)}
    </div>
  );
  const save = () => run(async () => {
    const dpx = x.diagnoses.find((y: any) => y.code === dp);
    const ax = x.acts.find((y: any) => y.code === act);
    await api(`/api/coding/${id}`, 'POST', { dp: { code: dp, label: dpx?.label, sources: dpSrc }, acts: ax ? [{ code: act, label: ax.label, sources: actSrc }] : [] });
    toast('Séjour codé : chaque code est relié à sa preuve'); onDone();
  });
  return (
    <Modal title={`Codage — ${x.patientName}`} onClose={onClose}>
      <p className="small muted">{x.reason} · {x.unit} · {fmtDate(x.arrivalAt)} → {fmtDate(x.dischargedAt)} · unités : {x.units.map((u: any) => u.unit).join(' → ')}</p>
      {x.missing.length > 0 && <div className="alert danger"><Icon name="alert" size={18} /><div className="small">Codage bloqué : {x.missing.join(' ; ')}. Une tâche a été adressée aux médecins de l'unité.</div></div>}
      {x.coded && <div className="alert ok"><Icon name="check" size={18} /><div className="small">Codé le {fmtDate(x.codedAt)} : DP {x.coded.dp.code} ({x.coded.dp.label}){x.coded.acts.length ? `, actes ${x.coded.acts.map((a: any) => a.code).join(', ')}` : ''}.</div></div>}
      {x.status === 'pret' && (
        <>
          <Field label="Diagnostic principal"><select value={dp} onChange={(e) => setDp(e.target.value)}><option value="">Choisir…</option>{x.diagnoses.map((y: any) => <option key={y.code} value={y.code}>{y.code} — {y.label}</option>)}</select></Field>
          <div className="xs muted" style={{ marginTop: 6 }}>Preuves (au moins une, obligatoire) :</div>
          {src(dpSrc, setDpSrc, ['diagnostic', 'resultat', 'note', 'document'])}
          {x.evidence.some((e: any) => e.kind === 'intervention') && (
            <>
              <Field label="Acte CCAM"><select value={act} onChange={(e) => setAct(e.target.value)}><option value="">Aucun</option>{x.acts.map((y: any) => <option key={y.code} value={y.code}>{y.code} — {y.label}</option>)}</select></Field>
              {act && src(actSrc, setActSrc, ['intervention'])}
            </>
          )}
          <button className="btn primary block" style={{ marginTop: 12 }} disabled={busy || !dp || !dpSrc.length || (Boolean(act) && !actSrc.length)} onClick={save}>Coder le séjour</button>
        </>
      )}
      <button className="btn ghost small" style={{ marginTop: 10 }} onClick={() => window.open(`/api/coding/${id}/record`, '_blank', 'noopener')}><Icon name="file" size={16} />Résumé de séjour avec preuves (JSON pour l'outil de codage)</button>
    </Modal>
  );
}

/* ---------------- Quality: indicator factory ---------------- */

export function QualitePage({ me, extra }: { me: Me; extra?: ReactNode }) {
  const d = useApi<any>('/api/indicators');
  const reports = useApi<any[]>('/api/indicators/reports');
  const { busy, run } = useBusy();
  const x = d.data;
  return (
    <>
      <PageHeader title="Indicateurs et qualité" sub="Calculés depuis les horodatages et les données structurées : pas de relecture de 70 dossiers par indicateur. Le responsable qualité signe le rapport du mois."
        actions={can(me, 'quality.manage') && <button className="btn primary" disabled={busy || !x} onClick={() => run(async () => { await api('/api/indicators/sign', 'POST', {}); toast('Rapport du mois signé et scellé (empreinte SHA-256)'); await reports.reload(); })}><Icon name="check" size={18} />Signer le rapport du mois</button>} />
      {!x ? <Spinner /> : (
        <>
          <Card title={`Lettres de liaison — ${x.lettres.stays} séjours (30 j)`} icon="file" actions={<span className={`badge ${x.lettres.score >= 80 ? 'ok' : 'warn'}`}>score {x.lettres.score ?? '—'} / 100</span>}>
            {x.lettres.criteria.map((c: any) => (
              <div key={c.key} style={{ marginBottom: 10 }}>
                <div className="row small"><span>{c.label}</span><span className="spacer" /><b>{pctTxt(c.rate)}</b></div>
                <div className="bar"><i style={{ width: `${c.rate ?? 0}%`, background: (c.rate ?? 0) >= 80 ? 'var(--ok)' : 'var(--warn)' }} /></div>
              </div>
            ))}
            <p className="xs muted">Critères inspirés de l'indicateur HAS de qualité de la lettre de liaison ; la liste officielle en vigueur doit être reprise avant tout envoi réglementaire.</p>
          </Card>
          <div className="stats">
            <Stat icon="calendar" value={pctTxt(x.flux.forecastCompleteness)} label="séjours avec date de sortie prévisionnelle" />
            <Stat icon="door" value={pctTxt(x.flux.beforeNoonRate)} label="sorties avant midi" />
            <Stat icon="bed" value={x.flux.decisionToBedMedianMin !== null ? `${x.flux.decisionToBedMedianMin} min` : '—'} label={`délai décision → lit (9e décile ${x.flux.decisionToBedP90Min ?? '—'} min)`} />
            <Stat icon="clock" tone="warn" value={`${x.flux.avoidableDays} j`} label="journées évitables (patients sortants)" />
            <Stat icon="message" value={x.urgences.opinionMedianMin !== null ? `${x.urgences.opinionMedianMin} min` : '—'} label={`délai médian d'avis (${pctTxt(x.urgences.opinionWrittenRate)} rédigés)`} />
            <Stat icon="siren" value={pctTxt(x.urgences.rpu.rate)} label="RPU exploitables" />
            <Stat icon="scissors" value={pctTxt(x.bloc.occupancyRate)} label={`occupation du bloc (cible ${x.bloc.occupancyTarget} %)`} />
            <Stat icon="truck" value={`${x.transport.bedHoursLost} h`} label="heures-lit perdues (transport)" />
            <Stat icon="euro" tone={(x.facturation.rejectionRate ?? 0) > 5 ? 'danger' : 'ok'} value={pctTxt(x.facturation.rejectionRate)} label="taux de rejet des factures" />
            <Stat icon="timer" value={x.facturation.billingDelayMedianDays !== null ? `${x.facturation.billingDelayMedianDays} j` : '—'} label={`délai médian de facturation (cible ${x.facturation.billingDelayTarget} j)`} />
            <Stat icon="list" tone={(x.codage.exhaustiveness ?? 0) < x.codage.norm ? 'warn' : 'ok'} value={pctTxt(x.codage.exhaustiveness)} label={`exhaustivité PMSI du mois (norme ${x.codage.norm} %)`} />
          </div>
          {x.facturation.byCause.length > 0 && <Card title="Rejets de factures par cause" icon="euro">{x.facturation.byCause.map((c: any) => <ListItem key={c.cause} icon="alert" title={c.label} meta={<b>{c.n}</b>} />)}</Card>}
        </>
      )}
      {extra}
      <Card title="Rapports signés" icon="shield">
        {reports.data?.length ? reports.data.map((r) => <ListItem key={r.id} icon="file" title={`Rapport ${r.period}`} sub={`Signé par ${r.signed_by} le ${fmtDateTime(r.signed_at)} · empreinte ${r.hash.slice(0, 12)}…`} onClick={() => window.open(`/api/indicators/reports/${r.id}/print`, '_blank', 'noopener')} />) : <Empty>Aucun rapport signé.</Empty>}
      </Card>
      <p className="xs muted">Mis à jour {since(x?.computedAt)} — période {x ? `${fmtDate(x.period.from)} → ${fmtDate(x.period.to)}` : ''}.</p>
    </>
  );
}

/* ---------------- Social worker: open orientation requests ---------------- */

export function OrientationsPage() {
  const d = useApi<any[]>('/api/orientations');
  return (
    <>
      <PageHeader title="Orientations de sortie" sub="Demandes ViaTrajectoire en cours : volet social à compléter, réponses suivies, relances automatiques." />
      <Card flush>
        {!d.data ? <Spinner /> : d.data.length ? (
          <div className="list">
            {d.data.map((o) => {
              const [l, t] = ORI_STATUS[o.status] ?? [o.status, ''];
              const accords = o.targets.filter((x: any) => x.status === 'accord').length;
              return <ListItem key={o.id} icon="route" href={`#/sejours/${o.encounterId}?tab=parcours`} title={`${o.patientName} — ${o.kindLabel}`}
                sub={`${o.unit ?? ''} · ${o.targets.length} établissement(s) · volet social ${o.socialSigned ? 'signé' : 'à compléter'}`}
                meta={<>{accords > 0 && <span className="badge ok">{accords} accord(s)</span>}<span className={`badge ${t}`}>{l}</span></>} />;
            })}
          </div>
        ) : <Empty icon="route">Aucune demande en cours.</Empty>}
      </Card>
    </>
  );
}
