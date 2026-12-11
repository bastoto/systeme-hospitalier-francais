import { useEffect, useState } from 'react';
import { api, age, Avatar, Card, DOC_STATUS, Empty, ENC_STATUS, Field, fmtDate, fmtDateTime, go, Icon, IdStatus, ListItem, Modal, PageHeader, Runs, Spinner, toast, useApi, useBusy } from '../ui.tsx';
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

function PatientRow({ p }: { p: any }) {
  return (
    <ListItem avatar={p.name} href={`#/patients/${p.id}`}
      title={p.name}
      sub={<>Né(e) {p.birthName} · {fmtDate(p.birthDate)} · {age(p.birthDate)} ans · <span className="mono">{p.ipp}</span></>}
      meta={<><IdStatus s={p.status} />{p.activeEncounter && <span className="badge brand">{p.activeEncounter.unit} · {ENC_STATUS[p.activeEncounter.status]}</span>}</>}
    />
  );
}

export function PatientsPage({ me, startNew }: { me: Me; startNew?: boolean }) {
  const [q, setQ] = useState({ name: '', birthDate: '', ins: '', ipp: '' });
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(false);
  const list = useApi<any[]>(`/api/patients${query}`, [query]);
  const creating = Boolean(startNew);
  const search = () => {
    const p = new URLSearchParams(Object.entries(q).filter(([, v]) => v.trim()) as [string, string][]);
    setQuery(p.toString() ? `?${p}` : '');
  };
  if (creating) return <NewPatient onCancel={() => go('/patients')} />;
  return (
    <>
      <PageHeader title="Patients" sub="Recherche sur données chiffrées par index aveugles : aucun nom n'est stocké en clair."
        actions={can(me, 'patient.write') && <a className="btn primary" href="#/patients/nouveau"><Icon name="userPlus" size={18} />Nouvelle admission</a>} />
      <Card>
        <form onSubmit={(e) => { e.preventDefault(); search(); }}>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <div className="searchbar" style={{ flex: 1 }}><Icon name="search" size={18} /><input placeholder="Nom (de naissance ou utilisé, phonétique)" value={q.name} onChange={(e) => setQ({ ...q, name: e.target.value })} enterKeyHint="search" /></div>
            <button type="button" className={`btn ${filters ? 'soft' : 'ghost'} icon-only`} onClick={() => setFilters(!filters)} aria-label="Filtres"><Icon name="list" size={18} /></button>
            <button className="btn icon-only" aria-label="Rechercher"><Icon name="search" size={18} /></button>
          </div>
          {filters && (
            <div className="form" style={{ marginTop: 12 }}>
              <Field label="Date de naissance"><input type="date" value={q.birthDate} onChange={(e) => setQ({ ...q, birthDate: e.target.value })} /></Field>
              <Field label="Matricule INS"><input inputMode="numeric" value={q.ins} onChange={(e) => setQ({ ...q, ins: e.target.value })} /></Field>
              <Field label="IPP"><input value={q.ipp} onChange={(e) => setQ({ ...q, ipp: e.target.value })} /></Field>
            </div>
          )}
        </form>
      </Card>
      <Card flush title={query ? 'Résultats' : 'Dossiers récents'} icon="users">
        {!list.data ? <div style={{ padding: 16 }}><Spinner /></div> : list.data.length ? <div className="list">{list.data.map((p) => <PatientRow key={p.id} p={p} />)}</div> : <Empty icon="search">Aucun patient trouvé.</Empty>}
      </Card>
    </>
  );
}

function NewPatient({ onCancel }: { onCancel: () => void }) {
  const [f, setF] = useState<Form>(EMPTY);
  const [source, setSource] = useState('saisie');
  const [amo, setAmo] = useState<any>(null);
  const [dups, setDups] = useState<any[]>([]);
  const [sheet, setSheet] = useState<null | 'card' | 'assist'>(null);
  const [text, setText] = useState('');
  const [assistInfo, setAssistInfo] = useState<string | null>(null);
  const [more, setMore] = useState(false);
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
    setSheet(null);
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
    setSheet(null);
    setAssistInfo(`${Object.keys(x).length} champ(s) extrait(s) — ${r.mode === 'ia' ? 'Mistral (local)' : 'règles, IA indisponible'}${r.unverified.length ? ` · à vérifier : ${r.unverified.join(', ')}` : ''}. Vérifiez chaque champ.`);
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
    <>
      <PageHeader title="Nouvelle admission" sub="Saisie unique : ces informations ne seront plus jamais redemandées." back="#/patients" actions={<button className="btn ghost" onClick={onCancel}>Annuler</button>} />
      <div className="grid2" style={{ marginBottom: 4 }}>
        <button className="unitcard" onClick={() => setSheet('card')}>
          <div className="row"><span className="li-ic"><Icon name="card" /></span><div><b>Lire la carte Vitale</b><div className="small muted">Identité et droits en un geste</div></div></div>
        </button>
        <button className="unitcard" onClick={() => setSheet('assist')}>
          <div className="row"><span className="li-ic" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><Icon name="sparkles" /></span><div><b>Saisie assistée</b><div className="small muted">Depuis un courrier d'adressage (Mistral)</div></div></div>
        </button>
      </div>
      <div className="row" style={{ margin: '10px 0 14px' }}><span className="badge brand"><Icon name="pin" size={13} />Source : {SOURCE_LABEL[source]}</span>{assistInfo && <span className="small muted">{assistInfo}</span>}</div>

      {dups.length > 0 && (
        <div className="alert warn" style={{ display: 'block' }}>
          <div className="row" style={{ marginBottom: 6 }}><Icon name="alert" /><b>Ce patient existe peut-être déjà</b></div>
          <div className="small">Ouvrez le dossier existant plutôt que d'en créer un nouveau.</div>
          <div className="list" style={{ marginTop: 6 }}>
            {dups.map((d) => <ListItem key={d.id} avatar={d.name} href={`#/patients/${d.id}`} title={d.name} sub={`${fmtDate(d.birthDate)} · ${d.ipp} · ${Math.round(d.score * 100)} % — ${d.reasons.join(', ')}`} />)}
          </div>
        </div>
      )}

      <Card title="Identité" icon="user">
        <p className="small muted">Traits stricts du Référentiel National d'Identitovigilance.</p>
        <div className="form">
          <Field label="Nom de naissance *"><input value={f.birthName} onChange={set('birthName')} autoCapitalize="characters" /></Field>
          <Field label="Prénom(s) de naissance * (tous, dans l'ordre)"><input value={f.givenNames} onChange={set('givenNames')} /></Field>
          <Field label="Date de naissance *"><input type="date" value={f.birthDate} onChange={set('birthDate')} /></Field>
          <Field label="Sexe *"><select value={f.sex} onChange={set('sex')}><option value="">—</option><option value="F">Féminin</option><option value="M">Masculin</option><option value="I">Indéterminé</option></select></Field>
          <Field label="Nom utilisé"><input value={f.usedName} onChange={set('usedName')} /></Field>
          <Field label="Prénom utilisé"><input value={f.usedGivenName} onChange={set('usedGivenName')} /></Field>
        </div>
      </Card>
      <Card title="Coordonnées" icon="phone">
        <div className="form">
          <Field label="Téléphone"><input type="tel" inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
          <Field label="Courriel"><input type="email" inputMode="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="Adresse" wide><input value={f.addressLine} onChange={set('addressLine')} autoComplete="street-address" /></Field>
          <Field label="Code postal"><input inputMode="numeric" value={f.postalCode} onChange={set('postalCode')} /></Field>
          <Field label="Ville"><input value={f.city} onChange={set('city')} /></Field>
        </div>
        <button className="btn ghost small" style={{ marginTop: 12 }} onClick={() => setMore(!more)}><Icon name={more ? 'chevronLeft' : 'plus'} size={16} />Médecin traitant, entourage, profession</button>
        {more && (
          <div className="form" style={{ marginTop: 12 }}>
            <Field label="Médecin traitant"><input value={f.gpName} onChange={set('gpName')} /></Field>
            <Field label="MSSanté du médecin traitant"><input type="email" value={f.gpMssante} onChange={set('gpMssante')} /></Field>
            <Field label="Personne de confiance"><input value={f.trustedPersonName} onChange={set('trustedPersonName')} /></Field>
            <Field label="Lien"><input value={f.trustedPersonRelation} onChange={set('trustedPersonRelation')} /></Field>
            <Field label="Téléphone personne de confiance"><input type="tel" value={f.trustedPersonPhone} onChange={set('trustedPersonPhone')} /></Field>
            <Field label="Profession"><input value={f.occupation} onChange={set('occupation')} /></Field>
            <Field label="Employeur"><input value={f.employer} onChange={set('employer')} /></Field>
          </div>
        )}
      </Card>
      {amo && <div className="alert ok"><Icon name="check" /><div>Droits lus sur la carte : {amo.regime}, {amo.caisse}, droits jusqu'au {fmtDate(amo.rightsUntil)}{amo.ald ? ', ALD' : ''}{amo.css ? ', CSS' : ''}. Ils seront contrôlés automatiquement.</div></div>}
      <Runs runs={runs} />
      <div className="actionbar">
        <button className="btn primary" disabled={busy || !f.birthName || !f.givenNames || !f.birthDate || !f.sex} onClick={create}>{busy ? <Spinner /> : <Icon name="check" size={18} />}Créer le dossier</button>
      </div>

      {sheet === 'card' && (
        <Modal title="Lecture de la carte Vitale" onClose={() => setSheet(null)}>
          <p className="small muted">Simulation : choisissez une carte de démonstration.</p>
          <div className="list">{cards.data?.map((c) => <ListItem key={c.cardId} icon="card" title={c.label} onClick={() => !busy && void readCard(c.cardId)} />)}</div>
        </Modal>
      )}
      {sheet === 'assist' && (
        <Modal title="Saisie assistée" onClose={() => setSheet(null)}>
          <p className="small muted">Collez un courrier d'adressage, une fiche de transfert ou des notes d'accueil. Mistral, hébergé dans l'établissement, propose les champs ; chaque valeur doit figurer dans le texte, et vous validez.</p>
          <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Exemple : Cher confrère, je vous adresse Mme NGUYEN Thi, née le 25/07/1992, demeurant 45 rue de la République 93200 Saint-Denis, tél. 06 55 44 33 22, pour douleurs abdominales. Dr Omar Belkacem'} />
          <button className="btn ai block" style={{ marginTop: 12 }} disabled={busy || !text.trim()} onClick={extract}>{busy ? <Spinner /> : <Icon name="sparkles" size={18} />}Extraire les champs</button>
        </Modal>
      )}
    </>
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
  if (p.error) return <div className="alert danger"><Icon name="alert" />{p.error}</div>;
  if (!p.data) return <Spinner />;
  const d = p.data;
  const i = d.identity;
  const pv = i.provenance ?? {};
  const active = d.encounters.find((e: any) => e.status !== 'sorti');
  const write = can(me, 'patient.write');
  const fullName = `${(i.usedName || i.birthName).toUpperCase()} ${i.usedGivenName || i.givenNames.split(' ')[0]}`;

  const insi = () => run(async () => {
    const r = await api<any>(`/api/patients/${id}/insi`, 'POST', {});
    if (!r.found) toast(`INSi : ${r.reason}`); else { toast(`INS récupérée — identité ${r.status}`); setRuns(r.runs); }
    await p.reload();
  });
  const checkDoc = () => run(async () => { const r = await api<any>(`/api/patients/${id}/id-document`, 'POST', { type: docType }); toast(`Pièce vérifiée — identité ${r.status}`); await p.reload(); });
  const cdri = () => run(async () => { const r = await api<any>(`/api/patients/${id}/coverage`, 'POST', { useCdri: true, amc: d.coverage?.coverage?.amc ?? null }); setRuns(r.runs); await p.reload(); });
  const cov = d.coverage;

  return (
    <>
      <section className="card">
        <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}>
          <Avatar name={fullName} size="lg" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <h1>{fullName}</h1>
            <div className="small muted" style={{ marginTop: 4 }}>Né(e) {i.birthName} · {fmtDate(i.birthDate)} · {age(i.birthDate)} ans · {i.sex} · <span className="mono">{d.ipp}</span></div>
            <div className="row" style={{ marginTop: 8, gap: 6 }}><IdStatus s={d.status} />{active && <span className="badge brand">{active.unit} · {ENC_STATUS[active.status]}</span>}</div>
          </div>
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          {active && <a className="btn primary" href={`#/sejours/${active.id}`}><Icon name="stethoscope" size={18} />Séjour en cours</a>}
          {!active && can(me, 'encounter.create') && <button className="btn primary" onClick={() => setModal('admit')}><Icon name="plus" size={18} />Admettre</button>}
          {write && <button className="btn ghost" onClick={() => setModal('edit')}><Icon name="phone" size={18} />Coordonnées</button>}
        </div>
      </section>
      <div className="steps">
        <span className={`step ${i.idDocument ? 'done' : ''}`}><Icon name={i.idDocument ? 'check' : 'card'} size={15} />Pièce vérifiée{i.idDocument ? ` (${i.idDocument.type})` : ''}</span>
        <span className={`step ${i.ins ? 'done' : ''}`}><Icon name={i.ins ? 'check' : 'shield'} size={15} />INS récupérée</span>
        <span className={`step ${d.status === 'qualifiee' ? 'done' : ''}`}><Icon name={d.status === 'qualifiee' ? 'check' : 'send'} size={15} />DMP et MSSanté possibles</span>
        <span className={`step ${cov?.status === 'ok' ? 'done' : ''}`}><Icon name={cov?.status === 'ok' ? 'check' : 'euro'} size={15} />Droits contrôlés</span>
      </div>
      <Runs runs={runs} />
      <div className="grid2">
        <div>
          <Card title="Identité" icon="user">
            <p className="xs muted">Survolez ou touchez une valeur pour voir sa provenance.</p>
            <dl className="kv">
              <dt>Nom de naissance</dt><ProvDD v={i.birthName} p={pv.birthName} />
              <dt>Prénom(s)</dt><ProvDD v={i.givenNames} p={pv.givenNames} />
              <dt>Nom / prénom utilisés</dt><ProvDD v={[i.usedName, i.usedGivenName].filter(Boolean).join(' ') || null} p={pv.usedName} />
              <dt>Matricule INS</dt><ProvDD v={i.ins ? `${i.ins.matricule}` : null} p={pv.ins} />
              <dt>Adresse</dt><ProvDD v={i.address ? `${i.address.line}, ${i.address.postalCode} ${i.address.city}` : null} p={pv.address} />
              <dt>Téléphone</dt><ProvDD v={i.phone} p={pv.phone} />
              <dt>Courriel</dt><ProvDD v={i.email} p={pv.email} />
              <dt>Médecin traitant</dt><ProvDD v={i.gp ? `${i.gp.name}${i.gp.mssante ? ` — ${i.gp.mssante}` : ''}` : null} p={pv.gp} />
              <dt>Personne de confiance</dt><ProvDD v={i.trustedPerson ? `${i.trustedPerson.name} (${i.trustedPerson.relation}) ${i.trustedPerson.phone}` : null} p={pv.trustedPerson} />
              <dt>Profession</dt><ProvDD v={[i.occupation, i.employer].filter(Boolean).join(' — ') || null} p={pv.occupation} />
            </dl>
            {i.ins && <p className="xs muted" style={{ marginTop: 12 }}>Traits issus de l'INSi : non modifiables à la main (RNIV). Toute anomalie se signale à la cellule d'identitovigilance.</p>}
          </Card>
          {write && d.status !== 'qualifiee' && (
            <Card title="Qualifier l'identité" icon="shield">
              <div className="stack">
                <select value={docType} onChange={(e) => setDocType(e.target.value)}>
                  <option value="CNI">Carte nationale d'identité</option><option value="passeport">Passeport</option><option value="titre_sejour">Titre de séjour</option>
                  <option value="acte_naissance">Extrait d'acte de naissance (faible confiance)</option><option value="livret_famille">Livret de famille (faible confiance)</option>
                </select>
                <div className="row"><button className="btn ghost" style={{ flex: 1 }} disabled={busy} onClick={checkDoc}><Icon name="card" size={18} />Pièce vérifiée</button><button className="btn" style={{ flex: 1 }} disabled={busy} onClick={insi}><Icon name="shield" size={18} />Interroger l'INSi</button></div>
              </div>
            </Card>
          )}
        </div>
        <div>
          <Card title="Droits et facturation" icon="euro" actions={cov && <span className={`badge ${cov.status === 'ok' ? 'ok' : cov.status === 'bloquant' ? 'danger' : 'warn'}`}>{cov.status === 'ok' ? 'Complet' : cov.status === 'bloquant' ? 'Bloquant' : 'À compléter'}</span>}>
            {cov ? (
              <>
                <dl className="kv">
                  <dt>Assurance maladie</dt><dd>{cov.coverage.amo ? `${cov.coverage.amo.regime} — ${cov.coverage.amo.caisse}, droits au ${fmtDate(cov.coverage.amo.rightsUntil)}${cov.coverage.amo.ald ? ' · ALD' : ''}${cov.coverage.amo.css ? ' · CSS' : ''}` : '—'}</dd>
                  <dt>Complémentaire</dt><dd>{cov.coverage.amc ? `${cov.coverage.amc.name} (${cov.coverage.amc.contract})${cov.coverage.amc.roc ? ' · ROC' : ' · hors ROC'}` : '—'}</dd>
                  <dt>Contrôlé le</dt><dd>{fmtDateTime(cov.checkedAt)}</dd>
                </dl>
                {cov.findings.map((x: any) => <div key={x.code} className={`alert ${x.level === 'bloquant' ? 'danger' : x.level === 'avertissement' ? 'warn' : 'info'}`}><Icon name={x.level === 'info' ? 'eye' : 'alert'} size={18} /><div><b>{x.message}</b> {x.action}</div></div>)}
              </>
            ) : <Empty icon="euro">Droits non vérifiés.</Empty>}
            {can(me, 'coverage.write') && (
              <div className="row" style={{ marginTop: 10 }}>
                <button className="btn soft small" onClick={() => setModal('card')}><Icon name="card" size={16} />Carte Vitale</button>
                <button className="btn soft small" disabled={busy || !i.ins} title={!i.ins ? 'Nécessite l\'INS' : ''} onClick={cdri}><Icon name="refresh" size={16} />CDRi</button>
                <button className="btn soft small" onClick={() => setModal('mutuelle')}><Icon name="plus" size={16} />Mutuelle</button>
              </div>
            )}
          </Card>
          <Card title="Séjours" icon="stethoscope" flush>
            {d.encounters.length ? <div className="list">{d.encounters.map((e: any) => (
              <ListItem key={e.id} icon={e.kind === 'urgence' ? 'siren' : 'bed'} href={`#/sejours/${e.id}`} title={e.reason} sub={`${e.kind === 'urgence' ? 'Urgences' : 'Hospitalisation'} · ${e.unit} · ${fmtDateTime(e.arrivalAt)}`} meta={<span className={`badge ${e.status === 'sorti' ? '' : 'brand'}`}>{ENC_STATUS[e.status]}</span>} />
            ))}</div> : <Empty>Aucun séjour.</Empty>}
          </Card>
          <Card title="Documents" icon="file" flush>
            {d.documents.length ? <div className="list">{d.documents.map((doc: any) => {
              const [l, c] = DOC_STATUS[doc.status] ?? [doc.status, ''];
              return <ListItem key={doc.id} icon="file" href={`#/documents/${doc.id}`} title={doc.title} sub={fmtDateTime(doc.created_at)} meta={<>{doc.ai_assisted ? <span className="badge accent">IA</span> : null}<span className={`badge ${c}`}>{l}</span></>} />;
            })}</div> : <Empty>Aucun document.</Empty>}
          </Card>
        </div>
      </div>
      {modal === 'edit' && <EditContacts identity={i} id={id} onDone={(r) => { setModal(null); setRuns(r); void p.reload(); }} onClose={() => setModal(null)} />}
      {modal === 'admit' && <AdmitModal patientId={id} onClose={() => setModal(null)} />}
      {modal === 'mutuelle' && <MutuelleModal patientId={id} amo={cov?.coverage?.amo} onDone={(r) => { setModal(null); setRuns(r); void p.reload(); }} onClose={() => setModal(null)} />}
      {modal === 'card' && <CardModal patientId={id} amc={cov?.coverage?.amc} onDone={(r) => { setModal(null); setRuns(r); void p.reload(); }} onClose={() => setModal(null)} />}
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
    toast('Coordonnées mises à jour : tous les futurs documents en tiennent compte');
    onDone(r.runs);
  });
  return (
    <Modal title="Coordonnées et entourage" onClose={onClose}>
      <div className="form">
        <Field label="Nom utilisé"><input value={f.usedName} onChange={set('usedName')} /></Field>
        <Field label="Prénom utilisé"><input value={f.usedGivenName} onChange={set('usedGivenName')} /></Field>
        <Field label="Téléphone"><input type="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Courriel"><input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Adresse" wide><input value={f.addressLine} onChange={set('addressLine')} /></Field>
        <Field label="Code postal"><input inputMode="numeric" value={f.postalCode} onChange={set('postalCode')} /></Field>
        <Field label="Ville"><input value={f.city} onChange={set('city')} /></Field>
        <Field label="Médecin traitant"><input value={f.gpName} onChange={set('gpName')} /></Field>
        <Field label="MSSanté du médecin traitant"><input type="email" value={f.gpMssante} onChange={set('gpMssante')} /></Field>
        <Field label="Personne de confiance"><input value={f.trustedPersonName} onChange={set('trustedPersonName')} /></Field>
        <Field label="Lien"><input value={f.trustedPersonRelation} onChange={set('trustedPersonRelation')} /></Field>
        <Field label="Téléphone"><input type="tel" value={f.trustedPersonPhone} onChange={set('trustedPersonPhone')} /></Field>
        <Field label="Profession"><input value={f.occupation} onChange={set('occupation')} /></Field>
        <Field label="Employeur"><input value={f.employer} onChange={set('employer')} /></Field>
      </div>
      <button className="btn primary block" style={{ marginTop: 16 }} disabled={busy} onClick={save}>Enregistrer</button>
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
      <p className="small muted">Identité, droits et coordonnées sont déjà connus : seul le motif est demandé.</p>
      <div className="form">
        <Field label="Type"><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value, unit: e.target.value === 'urgence' ? 'URG' : f.unit === 'URG' ? 'MED' : f.unit })}><option value="urgence">Passage aux urgences</option><option value="hospitalisation">Hospitalisation</option><option value="ambulatoire">Ambulatoire</option></select></Field>
        <Field label="Service"><select value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>{units.data?.map((u) => <option key={u.code} value={u.code}>{u.name}</option>)}</select></Field>
        <Field label="Mode d'arrivée"><select value={f.arrivalMode} onChange={(e) => setF({ ...f, arrivalMode: e.target.value })}>{['Moyens personnels', 'Ambulance privée', 'Pompiers', 'SMUR', 'Forces de l\'ordre', 'Transfert'].map((m) => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Adressé par"><input value={f.referredBy} onChange={(e) => setF({ ...f, referredBy: e.target.value })} /></Field>
        <Field label="Motif *" wide><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
        <label className="check wide"><input type="checkbox" checked={f.at} onChange={(e) => setF({ ...f, at: e.target.checked })} />Accident du travail</label>
        {f.at && <><Field label="Date de l'accident"><input type="date" value={f.atDate} onChange={(e) => setF({ ...f, atDate: e.target.value })} /></Field><Field label="Circonstances" wide><input value={f.atCirc} onChange={(e) => setF({ ...f, atCirc: e.target.value })} /></Field></>}
      </div>
      <button className="btn primary block" style={{ marginTop: 16 }} disabled={busy || !f.reason.trim()} onClick={submit}>{busy ? <Spinner /> : null}Admettre</button>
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
        <label className="check"><input type="checkbox" checked={f.roc} onChange={(e) => setF({ ...f, roc: e.target.checked })} />Raccordée à ROC</label>
      </div>
      <button className="btn primary block" style={{ marginTop: 16 }} disabled={busy || !f.name} onClick={save}>Enregistrer et contrôler</button>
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
    <Modal title="Lecture de la carte Vitale" onClose={onClose}>
      <p className="small muted">Simulation : choisissez une carte de démonstration.</p>
      <div className="list">{cards.data?.map((c) => <ListItem key={c.cardId} icon="card" title={c.label} onClick={() => !busy && void read(c.cardId)} />)}</div>
    </Modal>
  );
}
