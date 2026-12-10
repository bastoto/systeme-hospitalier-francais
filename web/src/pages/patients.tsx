import { useEffect, useState } from 'react';
import { api, age, Card, Empty, Field, fmtDate, fmtDateTime, go, IdStatus, Modal, Runs, toast, useApi, useBusy, ENC_STATUS } from '../ui.tsx';
import { can, type Me } from '../App.tsx';

const SOURCE_LABEL: Record<string, string> = {
  carte_vitale: 'carte Vitale', insi: 'téléservice INSi', saisie: 'saisie manuelle', saisie_assistee: 'saisie assistée (IA)', piece_identite: 'pièce d\'identité', portail_patient: 'pré-admission en ligne',
};

type Form = Record<string, string>;
const EMPTY: Form = { birthName: '', usedName: '', givenNames: '', usedGivenName: '', sex: '', birthDate: '', birthPlaceCode: '', phone: '', email: '', addressLine: '', postalCode: '', city: '', gpName: '', gpMssante: '', trustedPersonName: '', trustedPersonRelation: '', trustedPersonPhone: '', occupation: '', employer: '' };

function toIdentity(f: Form) {
  const clean = (v: string) => v.trim() || undefined;
  return {
    birthName: f.birthName.trim().toUpperCase(), usedName: clean(f.usedName)?.toUpperCase(), givenNames: f.givenNames.trim(), usedGivenName: clean(f.usedGivenName),
    sex: f.sex, birthDate: f.birthDate, birthPlaceCode: clean(f.birthPlaceCode), phone: clean(f.phone), email: clean(f.email),
    address: f.addressLine.trim() ? { line: f.addressLine.trim(), postalCode: f.postalCode.trim(), city: f.city.trim() } : undefined,
    gp: f.gpName.trim() ? { name: f.gpName.trim(), mssante: clean(f.gpMssante) } : undefined,
    trustedPerson: f.trustedPersonName.trim() ? { name: f.trustedPersonName.trim(), relation: f.trustedPersonRelation.trim(), phone: f.trustedPersonPhone.trim() } : undefined,
    occupation: clean(f.occupation), employer: clean(f.employer),
  };
}

function PatientTable({ rows }: { rows: any[] }) {
  if (!rows.length) return <Empty>Aucun patient trouvé.</Empty>;
  return (
    <table className="t">
      <thead><tr><th>Patient</th><th>Naissance</th><th>IPP</th><th>Identité</th><th>Séjour en cours</th></tr></thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.id} className="click" onClick={() => go(`/patients/${p.id}`)}>
            <td><b>{p.name}</b><div className="small muted">Né(e) {p.birthName} — {p.givenNames}</div></td>
            <td>{fmtDate(p.birthDate)} <span className="muted">({age(p.birthDate)} ans, {p.sex})</span></td>
            <td className="mono">{p.ipp}</td>
            <td><IdStatus s={p.status} /></td>
            <td>{p.activeEncounter ? <span className="badge brand">{p.activeEncounter.unit} · {ENC_STATUS[p.activeEncounter.status]}</span> : <span className="muted">—</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PatientsPage({ me, startNew }: { me: Me; startNew?: boolean }) {
  const [q, setQ] = useState({ name: '', birthDate: '', ins: '', ipp: '' });
  const [query, setQuery] = useState('');
  const list = useApi<any[]>(`/api/patients${query}`, [query]);
  const [creating, setCreating] = useState(Boolean(startNew));
  const search = () => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v.trim()) as [string, string][]);
    setQuery(p.toString() ? `?${p}` : '');
  };
  return (
    <>
      <div className="topbar">
        <div><h1>Patients et admissions</h1><p className="sub">Recherche sur données chiffrées par index aveugles : le nom n'est jamais stocké en clair.</p></div>
        {can(me, 'patient.write') && !creating && <button className="btn" onClick={() => setCreating(true)}>Nouvelle admission</button>}
      </div>
      {creating && <NewPatient onCancel={() => setCreating(false)} />}
      <Card title="Rechercher un patient">
        <form className="form" onSubmit={(e) => { e.preventDefault(); search(); }}>
          <Field label="Nom (de naissance ou utilisé, recherche phonétique)"><input value={q.name} onChange={(e) => setQ({ ...q, name: e.target.value })} /></Field>
          <Field label="Date de naissance"><input type="date" value={q.birthDate} onChange={(e) => setQ({ ...q, birthDate: e.target.value })} /></Field>
          <Field label="Matricule INS"><input value={q.ins} onChange={(e) => setQ({ ...q, ins: e.target.value })} /></Field>
          <Field label="IPP"><input value={q.ipp} onChange={(e) => setQ({ ...q, ipp: e.target.value })} /></Field>
          <div className="row wide"><button className="btn">Rechercher</button><button type="button" className="btn ghost" onClick={() => { setQ({ name: '', birthDate: '', ins: '', ipp: '' }); setQuery(''); }}>Effacer</button></div>
        </form>
        <div style={{ marginTop: 12 }}>{list.data && <PatientTable rows={list.data} />}</div>
      </Card>
    </>
  );
}

function NewPatient({ onCancel }: { onCancel: () => void }) {
  const [f, setF] = useState<Form>(EMPTY);
  const [source, setSource] = useState('saisie');
  const [amo, setAmo] = useState<any>(null);
  const [dups, setDups] = useState<any[]>([]);
  const [assist, setAssist] = useState(false);
  const [text, setText] = useState('');
  const [assistInfo, setAssistInfo] = useState<string | null>(null);
  const [runs, setRuns] = useState<any[] | null>(null);
  const cards = useApi<{ cardId: string; label: string }[]>('/api/national/cards');
  const { busy, run } = useBusy();
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (!f.birthName.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(f.birthDate)) { setDups([]); return; }
    const t = setTimeout(() => {
      api<any[]>('/api/patients/check-duplicates', 'POST', { identity: { ...toIdentity(f), sex: f.sex || 'I' } }).then(setDups).catch(() => setDups([]));
    }, 400);
    return () => clearTimeout(t);
  }, [f.birthName, f.givenNames, f.birthDate, f.sex]);

  const readCard = (cardId: string) => run(async () => {
    const r = await api<any>('/api/national/carte-vitale', 'POST', { cardId });
    const b = r.beneficiary;
    setF({ ...f, birthName: b.birthName, givenNames: b.givenNames, sex: b.sex, birthDate: b.birthDate, addressLine: b.address.line, postalCode: b.address.postalCode, city: b.address.city });
    setAmo(r.amo);
    setSource('carte_vitale');
    toast('Carte Vitale lue : identité et droits pré-remplis');
  });

  const extract = () => run(async () => {
    const r = await api<any>('/api/assist/extract-identity', 'POST', { text });
    const x = r.fields;
    setF({
      ...f, birthName: x.birthName ?? f.birthName, usedName: x.usedName ?? f.usedName, givenNames: x.givenNames ?? f.givenNames, sex: x.sex ?? f.sex, birthDate: x.birthDate ?? f.birthDate,
      phone: x.phone ?? f.phone, email: x.email ?? f.email, addressLine: x.addressLine ?? f.addressLine, postalCode: x.postalCode ?? f.postalCode, city: x.city ?? f.city,
      gpName: x.gpName ?? f.gpName, trustedPersonName: x.trustedPersonName ?? f.trustedPersonName, trustedPersonPhone: x.trustedPersonPhone ?? f.trustedPersonPhone,
    });
    setSource('saisie_assistee');
    setAssistInfo(`${Object.keys(x).length} champ(s) extrait(s) — ${r.mode === 'ia' ? 'Mistral (local)' : 'règles (IA indisponible)'}${r.unverified.length ? ` · à vérifier : ${r.unverified.join(', ')}` : ''}. Vérifiez chaque champ avant d'enregistrer.`);
  });

  const create = () => run(async () => {
    const r = await api<any>('/api/patients', 'POST', { identity: toIdentity(f), source });
    let all = r.runs;
    if (amo) {
      const c = await api<any>(`/api/patients/${r.patient.id}/coverage`, 'POST', { amo, amc: null });
      all = [...all, ...c.runs];
    }
    setRuns(all);
    toast(`Dossier créé : ${r.patient.ipp}`);
    setTimeout(() => go(`/patients/${r.patient.id}`), 1600);
  });

  return (
    <Card title="Nouvelle admission" actions={<button className="btn ghost small" onClick={onCancel}>Annuler</button>}>
      <div className="row" style={{ marginBottom: 12 }}>
        <select style={{ maxWidth: 320 }} defaultValue="" onChange={(e) => e.target.value && readCard(e.target.value)} disabled={busy}>
          <option value="">Lire une carte Vitale (simulation)…</option>
          {cards.data?.map((c) => <option key={c.cardId} value={c.cardId}>{c.label}</option>)}
        </select>
        <button className="btn ai" onClick={() => setAssist(!assist)}>Saisie assistée depuis un courrier</button>
        <span className="badge brand">Source : {SOURCE_LABEL[source]}</span>
      </div>
      {assist && (
        <div className="card" style={{ background: '#f8fbfb' }}>
          <p className="small muted" style={{ marginTop: 0 }}>Collez un courrier d'adressage, une fiche de transfert ou des notes d'accueil. Mistral, hébergé dans l'établissement, propose les champs ; chaque valeur doit figurer dans le texte, et vous validez.</p>
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Exemple : Cher confrère, je vous adresse Mme NGUYEN Thi, née le 25/07/1992, demeurant 45 rue de la République 93200 Saint-Denis, tél. 06 55 44 33 22, pour douleurs abdominales. Dr Omar Belkacem'} />
          <div className="row" style={{ marginTop: 8 }}><button className="btn ai" disabled={busy || !text.trim()} onClick={extract}>Extraire les champs</button>{assistInfo && <span className="small muted">{assistInfo}</span>}</div>
        </div>
      )}
      {dups.length > 0 && (
        <div className="alert warn">
          <b>Ce patient existe peut-être déjà.</b> Utilisez le dossier existant plutôt que d'en créer un nouveau (risque de doublon).
          <table className="t" style={{ marginTop: 6 }}><tbody>
            {dups.map((d) => (
              <tr key={d.id}><td><b>{d.name}</b> — {fmtDate(d.birthDate)} · {d.ipp}</td><td><IdStatus s={d.status} /></td><td className="small">{Math.round(d.score * 100)} % · {d.reasons.join(', ')}</td>
                <td><button className="btn small" onClick={() => go(`/patients/${d.id}`)}>Ouvrir ce dossier</button></td></tr>
            ))}
          </tbody></table>
        </div>
      )}
      <h3>Identité (traits stricts RNIV)</h3>
      <div className="form">
        <Field label="Nom de naissance *"><input value={f.birthName} onChange={set('birthName')} /></Field>
        <Field label="Prénom(s) de naissance * (tous, dans l'ordre)"><input value={f.givenNames} onChange={set('givenNames')} /></Field>
        <Field label="Date de naissance *"><input type="date" value={f.birthDate} onChange={set('birthDate')} /></Field>
        <Field label="Sexe *"><select value={f.sex} onChange={set('sex')}><option value="">—</option><option value="F">Féminin</option><option value="M">Masculin</option><option value="I">Indéterminé</option></select></Field>
        <Field label="Code lieu de naissance (INSEE)"><input value={f.birthPlaceCode} onChange={set('birthPlaceCode')} /></Field>
        <Field label="Nom utilisé"><input value={f.usedName} onChange={set('usedName')} /></Field>
        <Field label="Prénom utilisé"><input value={f.usedGivenName} onChange={set('usedGivenName')} /></Field>
      </div>
      <h3>Coordonnées et entourage</h3>
      <div className="form">
        <Field label="Téléphone"><input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Courriel"><input value={f.email} onChange={set('email')} /></Field>
        <Field label="Adresse"><input value={f.addressLine} onChange={set('addressLine')} /></Field>
        <Field label="Code postal"><input value={f.postalCode} onChange={set('postalCode')} /></Field>
        <Field label="Ville"><input value={f.city} onChange={set('city')} /></Field>
        <Field label="Médecin traitant"><input value={f.gpName} onChange={set('gpName')} /></Field>
        <Field label="Adresse MSSanté du médecin traitant"><input value={f.gpMssante} onChange={set('gpMssante')} /></Field>
        <Field label="Personne de confiance"><input value={f.trustedPersonName} onChange={set('trustedPersonName')} /></Field>
        <Field label="Lien"><input value={f.trustedPersonRelation} onChange={set('trustedPersonRelation')} /></Field>
        <Field label="Téléphone personne de confiance"><input value={f.trustedPersonPhone} onChange={set('trustedPersonPhone')} /></Field>
        <Field label="Profession"><input value={f.occupation} onChange={set('occupation')} /></Field>
        <Field label="Employeur"><input value={f.employer} onChange={set('employer')} /></Field>
      </div>
      {amo && <div className="alert ok" style={{ marginTop: 12 }}>Droits AMO lus sur la carte : {amo.regime}, {amo.caisse}, droits jusqu'au {fmtDate(amo.rightsUntil)}{amo.ald ? ', ALD' : ''}{amo.css ? ', CSS' : ''}. Ils seront enregistrés et contrôlés automatiquement.</div>}
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn" disabled={busy || !f.birthName || !f.givenNames || !f.birthDate || !f.sex} onClick={create}>Créer le dossier</button>
        <span className="small muted">Ces informations ne seront plus jamais redemandées : tous les documents seront pré-remplis.</span>
      </div>
      <Runs runs={runs} />
    </Card>
  );
}

function ProvDD({ v, p }: { v?: string | null; p?: { source: string; by: string; at: string } }) {
  if (!v) return <dd className="muted">—</dd>;
  return <dd><span className="prov" title={p ? `Source : ${SOURCE_LABEL[p.source] ?? p.source} — ${p.by} — ${fmtDateTime(p.at)}` : ''}>{v}</span></dd>;
}

export function PatientPage({ me, id }: { me: Me; id: string }) {
  if (id === 'nouveau') return <PatientsPage me={me} startNew />;
  return <PatientView me={me} id={id} />;
}

function PatientView({ me, id }: { me: Me; id: string }) {
  const p = useApi<any>(`/api/patients/${id}`);
  const [runs, setRuns] = useState<any[] | null>(null);
  const [modal, setModal] = useState<null | 'edit' | 'admit' | 'mutuelle' | 'card'>(null);
  const [docType, setDocType] = useState('CNI');
  const { busy, run } = useBusy();
  if (p.error) return <div className="alert danger">{p.error}</div>;
  if (!p.data) return null;
  const d = p.data;
  const i = d.identity;
  const pv = i.provenance ?? {};
  const active = d.encounters.find((e: any) => e.status !== 'sorti');
  const write = can(me, 'patient.write');

  const insi = () => run(async () => {
    const r = await api<any>(`/api/patients/${id}/insi`, 'POST', {});
    if (!r.found) toast(`INSi : ${r.reason}`); else { toast(`INS récupérée — identité ${r.status}`); setRuns(r.runs); }
    await p.reload();
  });
  const checkDoc = () => run(async () => { const r = await api<any>(`/api/patients/${id}/id-document`, 'POST', { type: docType }); toast(`Pièce vérifiée — identité ${r.status}`); await p.reload(); });
  const cdri = () => run(async () => { const r = await api<any>(`/api/patients/${id}/coverage`, 'POST', { useCdri: true, amc: d.coverage?.coverage?.amc ?? null }); setRuns(r.runs); await p.reload(); });

  return (
    <>
      <div className="topbar">
        <div>
          <h1>{(i.usedName || i.birthName).toUpperCase()} {i.usedGivenName || i.givenNames.split(' ')[0]}</h1>
          <p className="sub">Né(e) {i.birthName} · {fmtDate(i.birthDate)} ({age(i.birthDate)} ans) · {i.sex} · <span className="mono">{d.ipp}</span> · <IdStatus s={d.status} /></p>
        </div>
        <div className="row">
          {active && <button className="btn" onClick={() => go(`/sejours/${active.id}`)}>Ouvrir le séjour en cours</button>}
          {!active && can(me, 'encounter.create') && <button className="btn" onClick={() => setModal('admit')}>Admettre</button>}
        </div>
      </div>
      <div className="steps">
        <span className={`step ${i.idDocument ? 'done' : ''}`}>{i.idDocument ? '✓' : '○'} Pièce d'identité vérifiée{i.idDocument ? ` (${i.idDocument.type})` : ''}</span>
        <span className={`step ${i.ins ? 'done' : ''}`}>{i.ins ? '✓' : '○'} INS récupérée (INSi)</span>
        <span className={`step ${d.status === 'qualifiee' ? 'done' : ''}`}>{d.status === 'qualifiee' ? '✓' : '○'} Identité qualifiée → DMP et MSSanté possibles</span>
        <span className={`step ${d.coverage?.status === 'ok' ? 'done' : ''}`}>{d.coverage?.status === 'ok' ? '✓' : '○'} Droits contrôlés</span>
      </div>
      <Runs runs={runs} />
      <div className="grid2">
        <div>
          <Card title="Identité" actions={write && <button className="btn ghost small" onClick={() => setModal('edit')}>Modifier les coordonnées</button>}>
            <p className="small muted" style={{ marginTop: 0 }}>Survolez une valeur pour voir sa provenance (qui, quand, quelle source).</p>
            <dl className="kv2">
              <dt>Nom de naissance</dt><ProvDD v={i.birthName} p={pv.birthName} />
              <dt>Prénom(s)</dt><ProvDD v={i.givenNames} p={pv.givenNames} />
              <dt>Nom / prénom utilisés</dt><ProvDD v={[i.usedName, i.usedGivenName].filter(Boolean).join(' ') || null} p={pv.usedName} />
              <dt>Matricule INS</dt><ProvDD v={i.ins ? `${i.ins.matricule} (OID ${i.ins.oid})` : null} p={pv.ins} />
              <dt>Lieu de naissance</dt><ProvDD v={i.birthPlaceCode} p={pv.birthPlaceCode} />
              <dt>Adresse</dt><ProvDD v={i.address ? `${i.address.line}, ${i.address.postalCode} ${i.address.city}` : null} p={pv.address} />
              <dt>Téléphone</dt><ProvDD v={i.phone} p={pv.phone} />
              <dt>Courriel</dt><ProvDD v={i.email} p={pv.email} />
              <dt>Médecin traitant</dt><ProvDD v={i.gp ? `${i.gp.name}${i.gp.mssante ? ` — ${i.gp.mssante}` : ''}` : null} p={pv.gp} />
              <dt>Personne de confiance</dt><ProvDD v={i.trustedPerson ? `${i.trustedPerson.name} (${i.trustedPerson.relation}) ${i.trustedPerson.phone}` : null} p={pv.trustedPerson} />
              <dt>Profession / employeur</dt><ProvDD v={[i.occupation, i.employer].filter(Boolean).join(' — ') || null} p={pv.occupation} />
            </dl>
            {i.ins && <p className="small muted">Les traits d'identité issus de l'INSi ne sont pas modifiables à la main (RNIV) : toute anomalie se signale à la cellule d'identitovigilance.</p>}
          </Card>
          {write && d.status !== 'qualifiee' && (
            <Card title="Qualifier l'identité">
              <div className="row">
                <select style={{ maxWidth: 260 }} value={docType} onChange={(e) => setDocType(e.target.value)}>
                  <option value="CNI">Carte nationale d'identité</option><option value="passeport">Passeport</option><option value="titre_sejour">Titre de séjour</option>
                  <option value="acte_naissance">Extrait d'acte de naissance (faible confiance)</option><option value="livret_famille">Livret de famille (faible confiance)</option>
                </select>
                <button className="btn ghost" disabled={busy} onClick={checkDoc}>Pièce vérifiée</button>
                <button className="btn" disabled={busy} onClick={insi}>Interroger l'INSi</button>
              </div>
            </Card>
          )}
        </div>
        <div>
          <Card title="Droits et facturation" actions={d.coverage && <span className={`badge ${d.coverage.status === 'ok' ? 'ok' : d.coverage.status === 'bloquant' ? 'danger' : 'warn'}`}>{d.coverage.status === 'ok' ? 'Complet' : d.coverage.status === 'bloquant' ? 'Bloquant' : 'À compléter'}</span>}>
            {d.coverage ? (
              <>
                <dl className="kv2">
                  <dt>Assurance maladie</dt><dd>{d.coverage.coverage.amo ? `${d.coverage.coverage.amo.regime} — ${d.coverage.coverage.amo.caisse}, droits au ${fmtDate(d.coverage.coverage.amo.rightsUntil)}${d.coverage.coverage.amo.ald ? ' · ALD' : ''}${d.coverage.coverage.amo.css ? ' · CSS' : ''}` : '—'}</dd>
                  <dt>Complémentaire</dt><dd>{d.coverage.coverage.amc ? `${d.coverage.coverage.amc.name} (${d.coverage.coverage.amc.contract})${d.coverage.coverage.amc.roc ? ' · ROC' : ' · hors ROC'}` : '—'}</dd>
                  <dt>Contrôlé le</dt><dd>{fmtDateTime(d.coverage.checkedAt)}</dd>
                </dl>
                {d.coverage.findings.map((x: any) => <div key={x.code} className={`alert ${x.level === 'bloquant' ? 'danger' : x.level === 'avertissement' ? 'warn' : 'info'}`}><b>{x.message}</b> {x.action}</div>)}
              </>
            ) : <Empty>Droits non vérifiés.</Empty>}
            {can(me, 'coverage.write') && (
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn ghost small" onClick={() => setModal('card')}>Lire la carte Vitale</button>
                <button className="btn ghost small" disabled={busy || !i.ins} title={!i.ins ? 'Nécessite l\'INS' : ''} onClick={cdri}>Interroger CDRi</button>
                <button className="btn ghost small" onClick={() => setModal('mutuelle')}>Complémentaire</button>
              </div>
            )}
          </Card>
          <Card title="Séjours">
            {d.encounters.length ? (
              <table className="t"><tbody>{d.encounters.map((e: any) => (
                <tr key={e.id} className="click" onClick={() => go(`/sejours/${e.id}`)}>
                  <td>{fmtDateTime(e.arrivalAt)}</td><td>{e.kind === 'urgence' ? 'Urgences' : 'Hospitalisation'} · {e.unit}</td><td>{e.reason}</td><td><span className="badge">{ENC_STATUS[e.status]}</span></td>
                </tr>))}</tbody></table>
            ) : <Empty>Aucun séjour.</Empty>}
          </Card>
          <Card title="Documents">
            {d.documents.length ? (
              <table className="t"><tbody>{d.documents.map((doc: any) => (
                <tr key={doc.id} className="click" onClick={() => go(`/documents/${doc.id}`)}>
                  <td>{doc.title}{doc.ai_assisted ? <span className="badge brand" style={{ marginLeft: 6 }}>IA</span> : null}</td><td>{fmtDateTime(doc.created_at)}</td>
                  <td><span className={`badge ${doc.status === 'brouillon' ? 'warn' : 'ok'}`}>{doc.status}</span></td>
                </tr>))}</tbody></table>
            ) : <Empty>Aucun document.</Empty>}
            {active && <p className="small muted">Générer d'autres documents depuis le séjour en cours.</p>}
          </Card>
        </div>
      </div>
      {modal === 'edit' && <EditContacts identity={i} id={id} onDone={(r) => { setModal(null); setRuns(r); void p.reload(); }} onClose={() => setModal(null)} />}
      {modal === 'admit' && <AdmitModal patientId={id} onClose={() => setModal(null)} />}
      {modal === 'mutuelle' && <MutuelleModal patientId={id} amo={d.coverage?.coverage?.amo} onDone={(r) => { setModal(null); setRuns(r); void p.reload(); }} onClose={() => setModal(null)} />}
      {modal === 'card' && <CardModal patientId={id} amc={d.coverage?.coverage?.amc} onDone={(r) => { setModal(null); setRuns(r); void p.reload(); }} onClose={() => setModal(null)} />}
    </>
  );
}

function EditContacts({ identity: i, id, onDone, onClose }: { identity: any; id: string; onDone: (runs: any[]) => void; onClose: () => void }) {
  const [f, setF] = useState<Form>({
    ...EMPTY, phone: i.phone ?? '', email: i.email ?? '', addressLine: i.address?.line ?? '', postalCode: i.address?.postalCode ?? '', city: i.address?.city ?? '',
    gpName: i.gp?.name ?? '', gpMssante: i.gp?.mssante ?? '', trustedPersonName: i.trustedPerson?.name ?? '', trustedPersonRelation: i.trustedPerson?.relation ?? '', trustedPersonPhone: i.trustedPerson?.phone ?? '',
    occupation: i.occupation ?? '', employer: i.employer ?? '', usedName: i.usedName ?? '', usedGivenName: i.usedGivenName ?? '',
  });
  const { busy, run } = useBusy();
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const save = () => run(async () => {
    const x = toIdentity({ ...f, birthName: i.birthName, givenNames: i.givenNames, sex: i.sex, birthDate: i.birthDate });
    const patch = { phone: x.phone, email: x.email, address: x.address, gp: x.gp, trustedPerson: x.trustedPerson, occupation: x.occupation, employer: x.employer, usedName: x.usedName, usedGivenName: x.usedGivenName };
    const r = await api<any>(`/api/patients/${id}`, 'PATCH', { patch, source: 'saisie' });
    toast('Coordonnées mises à jour — tous les futurs documents en tiennent compte');
    onDone(r.runs);
  });
  return (
    <Modal title="Coordonnées et entourage" onClose={onClose}>
      <div className="form">
        <Field label="Nom utilisé"><input value={f.usedName} onChange={set('usedName')} /></Field>
        <Field label="Prénom utilisé"><input value={f.usedGivenName} onChange={set('usedGivenName')} /></Field>
        <Field label="Téléphone"><input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Courriel"><input value={f.email} onChange={set('email')} /></Field>
        <Field label="Adresse" wide><input value={f.addressLine} onChange={set('addressLine')} /></Field>
        <Field label="Code postal"><input value={f.postalCode} onChange={set('postalCode')} /></Field>
        <Field label="Ville"><input value={f.city} onChange={set('city')} /></Field>
        <Field label="Médecin traitant"><input value={f.gpName} onChange={set('gpName')} /></Field>
        <Field label="MSSanté du médecin traitant"><input value={f.gpMssante} onChange={set('gpMssante')} /></Field>
        <Field label="Personne de confiance"><input value={f.trustedPersonName} onChange={set('trustedPersonName')} /></Field>
        <Field label="Lien"><input value={f.trustedPersonRelation} onChange={set('trustedPersonRelation')} /></Field>
        <Field label="Téléphone"><input value={f.trustedPersonPhone} onChange={set('trustedPersonPhone')} /></Field>
        <Field label="Profession"><input value={f.occupation} onChange={set('occupation')} /></Field>
        <Field label="Employeur"><input value={f.employer} onChange={set('employer')} /></Field>
      </div>
      <div className="row" style={{ marginTop: 14 }}><button className="btn" disabled={busy} onClick={save}>Enregistrer</button></div>
    </Modal>
  );
}

function AdmitModal({ patientId, onClose }: { patientId: string; onClose: () => void }) {
  const units = useApi<any[]>('/api/units');
  const [f, setF] = useState({ kind: 'urgence', unit: 'URG', reason: '', arrivalMode: 'Moyens personnels', referredBy: '', at: false, atDate: '', atCirc: '' });
  const [runs, setRuns] = useState<any[] | null>(null);
  const { busy, run } = useBusy();
  const submit = () => run(async () => {
    const r = await api<any>('/api/encounters', 'POST', {
      patientId, kind: f.kind, unit: f.unit, reason: f.reason, arrivalMode: f.arrivalMode, referredBy: f.referredBy || undefined,
      workAccident: f.at ? { date: f.atDate, circumstances: f.atCirc } : null,
    });
    setRuns(r.runs);
    setTimeout(() => go(`/sejours/${r.encounter.id}`), 1500);
  });
  return (
    <Modal title="Admission" onClose={onClose}>
      <p className="small muted" style={{ marginTop: 0 }}>L'identité, les droits et les coordonnées sont déjà connus : seul le motif est demandé.</p>
      <div className="form">
        <Field label="Type"><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value, unit: e.target.value === 'urgence' ? 'URG' : f.unit === 'URG' ? 'MED' : f.unit })}><option value="urgence">Passage aux urgences</option><option value="hospitalisation">Hospitalisation</option><option value="ambulatoire">Ambulatoire</option></select></Field>
        <Field label="Service"><select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>{units.data?.map((u) => <option key={u.code} value={u.code}>{u.name}</option>)}</select></Field>
        <Field label="Mode d'arrivée"><select value={f.arrivalMode} onChange={(e) => setF({ ...f, arrivalMode: e.target.value })}>{['Moyens personnels', 'Ambulance privée', 'Pompiers', 'SMUR', 'Forces de l\'ordre', 'Transfert'].map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Adressé par"><input value={f.referredBy} onChange={(e) => setF({ ...f, referredBy: e.target.value })} /></Field>
        <Field label="Motif *" wide><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
        <label className="check wide"><input type="checkbox" checked={f.at} onChange={(e) => setF({ ...f, at: e.target.checked })} /> Accident du travail</label>
        {f.at && <><Field label="Date de l'accident"><input type="date" value={f.atDate} onChange={(e) => setF({ ...f, atDate: e.target.value })} /></Field><Field label="Circonstances" wide><input value={f.atCirc} onChange={(e) => setF({ ...f, atCirc: e.target.value })} /></Field></>}
      </div>
      <div className="row" style={{ marginTop: 14 }}><button className="btn" disabled={busy || !f.reason.trim()} onClick={submit}>Admettre</button></div>
      <Runs runs={runs} />
    </Modal>
  );
}

function MutuelleModal({ patientId, amo, onDone, onClose }: { patientId: string; amo: any; onDone: (r: any[]) => void; onClose: () => void }) {
  const [f, setF] = useState({ name: '', number: '', contract: '', roc: true });
  const { busy, run } = useBusy();
  const save = () => run(async () => { const r = await api<any>(`/api/patients/${patientId}/coverage`, 'POST', { amo, amc: { ...f, source: 'carte_mutuelle' } }); onDone(r.runs); });
  return (
    <Modal title="Complémentaire santé" onClose={onClose}>
      <div className="form">
        <Field label="Organisme"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="N° AMC"><input value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} /></Field>
        <Field label="Contrat"><input value={f.contract} onChange={(e) => setF({ ...f, contract: e.target.value })} /></Field>
        <label className="check"><input type="checkbox" checked={f.roc} onChange={(e) => setF({ ...f, roc: e.target.checked })} /> Raccordée à ROC</label>
      </div>
      <div className="row" style={{ marginTop: 14 }}><button className="btn" disabled={busy || !f.name} onClick={save}>Enregistrer et contrôler</button></div>
    </Modal>
  );
}

function CardModal({ patientId, amc, onDone, onClose }: { patientId: string; amc: any; onDone: (r: any[]) => void; onClose: () => void }) {
  const cards = useApi<{ cardId: string; label: string }[]>('/api/national/cards');
  const { busy, run } = useBusy();
  const read = (cardId: string) => run(async () => {
    const c = await api<any>('/api/national/carte-vitale', 'POST', { cardId });
    const r = await api<any>(`/api/patients/${patientId}/coverage`, 'POST', { amo: c.amo, amc: amc ?? null });
    onDone(r.runs);
  });
  return (
    <Modal title="Lecture de la carte Vitale (simulation)" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {cards.data?.map((c) => <button key={c.cardId} className="btn ghost" disabled={busy} onClick={() => read(c.cardId)}>{c.label}</button>)}
      </div>
    </Modal>
  );
}
