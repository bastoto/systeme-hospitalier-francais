import { useEffect, useState } from 'react';
import { api, BED_LABEL, CAPACITY_LABEL, Card, Empty, Field, fmtDateTime, go, since, toast, useApi, useBusy } from '../ui.tsx';
import { can, type Me } from '../App.tsx';

const COLORS: Record<string, string> = { libre: 'var(--libre)', reserve: 'var(--reserve)', occupe: 'var(--occupe)', sortie_prevue: 'var(--sortie_prevue)', libere: 'var(--libere)', nettoyage: 'var(--nettoyage)' };
const closed = (b: any) => b.capacity_state === 'ferme_personnel' || b.capacity_state === 'ferme_travaux';
const initials = (name?: string) => (name ? name.split(' ').map((w) => w[0]).join('').slice(0, 3) : '');

export function BedsPage({ me }: { me: Me }) {
  const units = useApi<any[]>('/api/units');
  const [unit, setUnit] = useState(me.unit ?? 'MED');
  const [tick, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  useEffect(() => { const t = setInterval(refresh, 10_000); return () => clearInterval(t); }, []);
  return (
    <>
      <div className="topbar">
        <div><h1>Lits et flux patients</h1><p className="sub">État en temps réel : le dossier fait foi pour l'occupation ; les boutons et balises signalent départ, nettoyage et position.</p></div>
      </div>
      <Capacity me={me} tick={tick} onChange={refresh} />
      <div className="tabs">
        {units.data?.map((u) => <button key={u.code} className={unit === u.code ? 'on' : ''} onClick={() => setUnit(u.code)}>{u.name}</button>)}
        {can(me, 'device.manage') && <button className={unit === 'FLOTTE' ? 'on' : ''} onClick={() => setUnit('FLOTTE')}>Flotte connectée</button>}
      </div>
      {unit === 'FLOTTE' ? <Fleet tick={tick} onChange={refresh} /> : <UnitMap me={me} unit={unit} tick={tick} onChange={refresh} />}
    </>
  );
}

function Capacity({ me, tick, onChange }: { me: Me; tick: number; onChange: () => void }) {
  const c = useApi<any>('/api/beds/capacity', [tick]);
  const { busy, run } = useBusy();
  const publish = () => run(async () => { await api('/api/beds/publish-ror', 'POST', {}); toast('Disponibilités publiées au ROR (simulé)'); onChange(); });
  if (!c.data) return null;
  return (
    <Card title="Capacités (concepts ROR)" actions={<>
      <span className="small muted">Délai moyen départ → lit prêt : <b>{c.data.turnaroundMinutes ?? '—'} min</b></span>
      {can(me, 'bed.manage') && <button className="btn small" disabled={busy} onClick={publish}>Publier au ROR</button>}
    </>}>
      <table className="t">
        <thead><tr><th>Service</th><th>Installés</th><th>Ouverts</th><th>Fermés</th><th>Libres</th><th>Occupés</th><th>Sorties prévues</th><th>À nettoyer / en cours</th><th>Disponibles prévisionnels</th><th>Conflits</th></tr></thead>
        <tbody>{c.data.units.map((u: any) => (
          <tr key={u.unit}>
            <td><b>{u.name}</b></td><td>{u.installes}</td><td>{u.ouverts}</td>
            <td>{u.fermesPersonnel + u.fermesTravaux ? <span className="badge warn" title="Fermés faute de personnel / pour travaux">{u.fermesPersonnel} pers. · {u.fermesTravaux} trav.</span> : 0}</td>
            <td><b style={{ color: 'var(--libre)' }}>{u.libres}</b></td><td>{u.occupes + u.reserves}</td><td>{u.sortiesPrevues}</td><td>{u.liberes} / {u.nettoyage}</td>
            <td>{u.disponiblesPrevisionnels}</td><td>{u.conflits ? <span className="badge danger">{u.conflits}</span> : 0}</td>
          </tr>))}</tbody>
      </table>
    </Card>
  );
}

function UnitMap({ me, unit, tick, onChange }: { me: Me; unit: string; tick: number; onChange: () => void }) {
  const beds = useApi<any[]>(`/api/beds?unit=${unit}`, [tick]);
  const rooms = useApi<any[]>(`/api/rooms?unit=${unit}`);
  const [sel, setSel] = useState<string | null>(null);
  const bed = beds.data?.find((b) => b.id === sel);
  return (
    <div className="grid2" style={{ gridTemplateColumns: '1.7fr 1fr' }}>
      <div>
        <svg className="map" viewBox="0 0 1000 500" role="img" aria-label={`Plan du service ${unit}`}>
          <rect x="10" y="200" width="980" height="95" fill="#eef3f5" />
          <text x="500" y="250" textAnchor="middle" fill="#9aa9b2" fontSize="13">{unit === 'URG' ? 'Couloir des urgences' : 'Couloir'}</text>
          {rooms.data?.map((r) => (
            <g key={r.id}>
              <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="8" fill="#fff" stroke="#cfd9de" />
              <text x={r.x + 8} y={r.y + 18} fontSize="12" fill="#5b6b77" fontWeight="600">{r.label}</text>
            </g>
          ))}
          {beds.data?.map((b) => {
            const w = b.kind === 'brancard' ? 80 : 60, h = b.kind === 'brancard' ? 34 : 90;
            const fill = closed(b) ? 'url(#hatch)' : COLORS[b.status];
            return (
              <g key={b.id} onClick={() => setSel(b.id)} style={{ cursor: 'pointer' }}>
                <rect x={b.x} y={b.y} width={w} height={h} rx="7" fill={fill} stroke={sel === b.id ? '#14212b' : b.conflict ? '#7a0f0f' : 'none'} strokeWidth={sel === b.id || b.conflict ? 3 : 0} />
                <text x={b.x + w / 2} y={b.y + (b.kind === 'brancard' ? 21 : 36)} textAnchor="middle" fontSize="11" fill="#fff" fontWeight="700">{b.kind === 'brancard' ? b.label.replace('Brancard', 'Br.') : b.label.split('-').pop()}</text>
                {b.occupant && b.kind !== 'brancard' && <text x={b.x + w / 2} y={b.y + 56} textAnchor="middle" fontSize="12" fill="#fff">{initials(b.occupant.name)}</text>}
                {b.devices?.length > 0 && <circle cx={b.x + w - 8} cy={b.y + 8} r="5" fill="#fff" stroke="#0f4c5c" strokeWidth="2"><title>Dispositif connecté</title></circle>}
                {b.conflict && <text x={b.x + 6} y={b.y + 16} fontSize="14" fill="#fff" fontWeight="900">!</text>}
              </g>
            );
          })}
          <defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#b7bfc5" /><line x1="0" y1="0" x2="0" y2="8" stroke="#8c959d" strokeWidth="4" /></pattern></defs>
        </svg>
        <div className="legend" style={{ marginTop: 8 }}>
          {Object.entries(BED_LABEL).map(([k, l]) => <span key={k}><i style={{ background: COLORS[k] }} />{l}</span>)}
          <span><i style={{ background: '#a7b0b6' }} />Fermé</span><span>○ dispositif connecté</span><span><b>!</b> conflit à traiter</span>
        </div>
      </div>
      <div className="bedpanel">{bed ? <BedPanel me={me} bed={bed} onChange={onChange} /> : <Card><Empty>Sélectionnez un lit sur le plan.</Empty></Card>}</div>
    </div>
  );
}

function BedPanel({ me, bed, onChange }: { me: Me; bed: any; onChange: () => void }) {
  const ev = useApi<any[]>(`/api/beds/${bed.id}/events`, [bed.status, bed.capacity_state, bed.conflict, bed.zone]);
  const waiting = useApi<any[]>(can(me, 'bed.update') && bed.status === 'libre' ? '/api/encounters' : null, [bed.id]);
  const [enc, setEnc] = useState('');
  const [zone, setZone] = useState('');
  const { busy, run } = useBusy();
  const act = (fn: () => Promise<unknown>, msg: string) => run(async () => { await fn(); if (msg) toast(msg); onChange(); void ev.reload(); });
  const button = bed.devices?.find((d: any) => d.kind === 'bouton_lit');
  const tag = bed.devices?.find((d: any) => d.kind === 'balise_ble');
  const unplaced = (waiting.data ?? []).filter((e) => !e.bedId);
  return (
    <Card title={`${bed.label}`} actions={<span className="badge" style={{ background: closed(bed) ? '#e3e7ea' : COLORS[bed.status], color: closed(bed) ? '#444' : '#fff' }}>{closed(bed) ? CAPACITY_LABEL[bed.capacity_state] : BED_LABEL[bed.status]}</span>}>
      <dl className="kv2">
        <dt>Type</dt><dd>{bed.kind}</dd>
        <dt>Capacité</dt><dd>{CAPACITY_LABEL[bed.capacity_state]}</dd>
        <dt>Depuis</dt><dd>{since(bed.status_since)}</dd>
        {bed.zone && <><dt>Position (balise)</dt><dd>{bed.zone}</dd></>}
        <dt>Occupant</dt><dd>{bed.occupant ? <a href={`#/sejours/${bed.occupant.encounterId}`}>{bed.occupant.name} · {bed.occupant.ipp}</a> : '—'}</dd>
      </dl>
      {bed.conflict && <div className="alert danger"><b>Conflit :</b> {bed.conflict} {bed.occupant && <a href={`#/sejours/${bed.occupant.encounterId}`}>Ouvrir le séjour</a>}</div>}
      <h3>Actions</h3>
      <div className="row">
        {can(me, 'bed.update') && bed.status === 'libre' && !closed(bed) && <button className="btn ghost small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/status`, 'POST', { status: 'reserve' }), 'Lit réservé')}>Réserver</button>}
        {can(me, 'bed.update') && bed.status === 'reserve' && <button className="btn ghost small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/status`, 'POST', { status: 'libre' }), 'Réservation annulée')}>Annuler la réservation</button>}
        {can(me, 'bed.update') && bed.status === 'libere' && <button className="btn ghost small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/status`, 'POST', { status: 'nettoyage' }), 'Nettoyage commencé')}>Nettoyage commencé</button>}
        {can(me, 'bed.update') && bed.status === 'nettoyage' && <button className="btn ghost small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/status`, 'POST', { status: 'libre' }), 'Lit prêt')}>Nettoyage terminé</button>}
        {can(me, 'bed.manage') && bed.status === 'libre' && (closed(bed)
          ? <button className="btn ghost small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/capacity`, 'POST', { state: 'ouvert' }), 'Lit rouvert')}>Rouvrir</button>
          : <button className="btn ghost small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/capacity`, 'POST', { state: 'ferme_personnel', reason: 'Effectif insuffisant' }), 'Lit fermé (personnel)')}>Fermer (personnel)</button>)}
      </div>
      {can(me, 'bed.update') && bed.status === 'libre' && !closed(bed) && unplaced.length > 0 && (
        <div className="row" style={{ marginTop: 10 }}>
          <select value={enc} onChange={(e) => setEnc(e.target.value)} style={{ maxWidth: 260 }}>
            <option value="">Affecter un patient sans lit…</option>
            {unplaced.map((e) => <option key={e.id} value={e.id}>{e.patient.name} ({e.unit}, {since(e.arrivalAt)})</option>)}
          </select>
          <button className="btn small" disabled={!enc || busy} onClick={() => act(() => api(`/api/encounters/${enc}/bed`, 'POST', { bedId: bed.id }), 'Patient installé')}>Affecter</button>
        </div>
      )}
      {(button || tag) && (
        <>
          <h3>Dispositifs connectés (simulés)</h3>
          {button && (
            <div className="row">
              <span className="small">Bouton <span className="mono">{button.serial}</span> · batterie {button.battery ?? '—'} % · vu {since(button.last_seen)}</span>
              <button className="btn small" disabled={busy} title="Appui physique : patient parti → nettoyage commencé → nettoyage terminé" onClick={() => act(async () => {
                const r = await api<any>(`/api/sim/${button.serial}/press`, 'POST', {});
                toast({ libere: 'Signal : patient parti', nettoyage: 'Signal : nettoyage commencé', libre: 'Signal : lit prêt', conflit: 'Conflit détecté : tâche créée pour le gestionnaire de lits', ignore: 'Appui ignoré (lit déjà libre)' }[r.action as string] ?? r.action);
              }, '')}>Appuyer sur le bouton</button>
            </div>
          )}
          {tag && can(me, 'device.manage') && (
            <div className="row" style={{ marginTop: 8 }}>
              <span className="small">Balise <span className="mono">{tag.serial}</span></span>
              <select style={{ maxWidth: 200 }} value={zone} onChange={(e) => setZone(e.target.value)}><option value="">Nouvelle zone…</option>{['Couloir urgences', 'Box 3', 'Radiologie', 'Bloc opératoire', 'Ascenseur B', 'Médecine – 1er étage'].map((z) => <option key={z}>{z}</option>)}</select>
              <button className="btn small" disabled={!zone || busy} onClick={() => act(() => api(`/api/sim/${tag.serial}/zone`, 'POST', { zone }), 'Position mise à jour')}>Signaler</button>
            </div>
          )}
        </>
      )}
      <h3>Historique</h3>
      <div style={{ maxHeight: 260, overflow: 'auto' }}>
        {ev.data?.map((x) => <div key={x.id} className="small" style={{ marginBottom: 5 }}><span className="muted">{fmtDateTime(x.at)}</span> · {x.from_status !== x.to_status ? `${BED_LABEL[x.from_status] ?? CAPACITY_LABEL[x.from_status] ?? x.from_status} → ${BED_LABEL[x.to_status] ?? CAPACITY_LABEL[x.to_status] ?? x.to_status}` : 'signal'} <span className="badge">{x.source}</span> <span className="muted">{x.detail}</span></div>)}
      </div>
    </Card>
  );
}

function Fleet({ tick, onChange }: { tick: number; onChange: () => void }) {
  const devices = useApi<any[]>('/api/devices', [tick]);
  const sims = useApi<any[]>('/api/sim/devices', [tick]);
  const beds = useApi<any[]>('/api/beds');
  const [pair, setPair] = useState({ serial: '', code: '', bedId: '' });
  const { busy, run } = useBusy();
  const reload = () => { onChange(); void devices.reload(); void sims.reload(); };
  const pending = (devices.data ?? []).filter((d) => d.status === 'en_attente');
  return (
    <div className="grid2" style={{ gridTemplateColumns: '1.4fr 1fr' }}>
      <div>
        <Card title="Flotte de dispositifs">
          <p className="small muted" style={{ marginTop: 0 }}>Un bouton par lit (départ du patient, nettoyage) et des balises BLE sur les brancards (position à la pièce près ; le GPS ne fonctionne pas en intérieur). Chaque message est signé HMAC-SHA256 avec horodatage et anti-rejeu.</p>
          <table className="t">
            <thead><tr><th>N° de série</th><th>Type</th><th>État</th><th>Lit</th><th>Batterie</th><th>Dernier signal</th><th /></tr></thead>
            <tbody>{devices.data?.map((d) => (
              <tr key={d.id}>
                <td className="mono">{d.serial}</td><td>{d.kind === 'bouton_lit' ? 'Bouton de lit' : 'Balise BLE'}</td>
                <td><span className={`badge ${d.status === 'appaire' ? 'ok' : d.status === 'en_attente' ? 'warn' : ''}`}>{d.status === 'appaire' ? 'appairé' : d.status === 'en_attente' ? 'en attente' : 'retiré'}</span></td>
                <td>{d.bed_id ?? '—'}</td><td>{d.battery != null ? `${d.battery} %` : '—'}</td><td className="small">{d.last_seen ? since(d.last_seen) : '—'}</td>
                <td>{d.status === 'appaire' && <button className="btn ghost small" disabled={busy} onClick={() => run(async () => { await api(`/api/devices/${d.serial}/unpair`, 'POST', {}); toast('Dispositif retiré de la flotte'); reload(); })}>Retirer</button>}</td>
              </tr>))}</tbody>
          </table>
        </Card>
        <Card title="Appairer un dispositif">
          {pending.length ? (
            <div className="form">
              <Field label="Dispositif en attente"><select value={pair.serial} onChange={(e) => setPair({ ...pair, serial: e.target.value })}><option value="">—</option>{pending.map((d) => <option key={d.serial} value={d.serial}>{d.serial} ({d.kind})</option>)}</select></Field>
              <Field label="Code affiché par le dispositif"><input value={pair.code} onChange={(e) => setPair({ ...pair, code: e.target.value })} maxLength={6} /></Field>
              <Field label="Lit"><select value={pair.bedId} onChange={(e) => setPair({ ...pair, bedId: e.target.value })}><option value="">—</option>{beds.data?.map((b) => <option key={b.id} value={b.id}>{b.unit} · {b.label}</option>)}</select></Field>
              <div className="row wide"><button className="btn" disabled={busy || !pair.serial || pair.code.length !== 6 || !pair.bedId} onClick={() => run(async () => {
                await api('/api/devices/pair-confirm', 'POST', pair);
                await api(`/api/sim/${pair.serial}/collect`, 'POST', {}).catch(() => undefined);
                toast('Dispositif appairé et provisionné');
                setPair({ serial: '', code: '', bedId: '' });
                reload();
              })}>Appairer</button></div>
            </div>
          ) : <Empty>Aucun dispositif en mode appairage. Allumez-en un dans le simulateur.</Empty>}
        </Card>
      </div>
      <Card title="Simulateur de matériel">
        <p className="small muted" style={{ marginTop: 0 }}>Remplace le matériel pendant la preuve de concept : il signe ses messages comme le ferait le micrologiciel, donc toute la chaîne de sécurité côté serveur est réellement testée.</p>
        <div className="row">
          <button className="btn small" disabled={busy} onClick={() => run(async () => { await api('/api/sim/power-on', 'POST', { kind: 'bouton_lit' }); reload(); })}>Allumer un nouveau bouton</button>
          <button className="btn small" disabled={busy} onClick={() => run(async () => { await api('/api/sim/power-on', 'POST', { kind: 'balise_ble' }); reload(); })}>Allumer une nouvelle balise</button>
        </div>
        <table className="t" style={{ marginTop: 10 }}><tbody>
          {sims.data?.map((s) => (
            <tr key={s.serial}>
              <td className="mono">{s.serial}</td>
              <td>{s.provisioned ? <span className="badge ok">provisionné</span> : <span className="device-screen" title="Code affiché sur l'écran du dispositif">{s.code}</span>}</td>
              <td>{!s.provisioned && <button className="btn ghost small" onClick={() => setPair({ ...pair, serial: s.serial, code: s.code ?? '' })}>Utiliser ce code</button>}</td>
            </tr>
          ))}
        </tbody></table>
        <p className="small muted">Matériel cible : bouton BLE ou LoRa à pile, 3 états (patient parti, nettoyage commencé, terminé) ; balise BLE de précision pièce (2 à 5 m) sur les brancards.</p>
        <button className="btn ghost small" onClick={() => go('/lits')}>Retour au plan</button>
      </Card>
    </div>
  );
}
