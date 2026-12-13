import { useEffect, useMemo, useState } from 'react';
import { api, BED_COLOR, BED_LABEL, CAPACITY_LABEL, Card, Empty, Field, fmtDateTime, Icon, initials, ListItem, Modal, PageHeader, RTable, since, Spinner, toast, useApi, useBusy, useIsDesktop } from '../ui.tsx';
import { can, type Me } from '../App.tsx';
import { BedFlow } from './phase1.tsx';

const closed = (b: any) => b.capacity_state === 'ferme_personnel' || b.capacity_state === 'ferme_travaux';
/** Bed name inside its room: "lit porte" / "lit fenêtre", as staff say it. */
const tileLabel = (b: any) => b.kind === 'brancard' ? b.label.replace('Brancard ', 'Br. ') : b.kind === 'box' ? b.label : ({ P: 'Porte', F: 'Fenêtre' } as Record<string, string>)[b.label.split('-').pop()] ?? b.label;
/** Full, human description of where a bed is. */
export const bedPlace = (b: any, unit?: any) => {
  const side = ({ P: 'lit côté porte', F: 'lit côté fenêtre' } as Record<string, string>)[b.label.split('-').pop()];
  const room = b.label.replace(/-[PF]$/, '');
  return [side ? `${room} · ${side}` : b.label, unit?.name, unit?.floor].filter(Boolean).join(' — ');
};

/* ---------------- Floors ---------------- */

export const floorLevel = (f?: string | null) => (!f ? 99 : /^rdc/i.test(f) ? 0 : Number.parseInt(f, 10) || 99);
const floorShort = (f: string) => (/^rdc/i.test(f) ? 'RDC' : f.replace(' étage', ''));
function floorsOf(units: any[]) {
  return [...new Set(units.map((u) => u.floor as string))].sort((a, b) => floorLevel(a) - floorLevel(b));
}
const isFree = (b: any) => b.status === 'libre' && !closed(b);

function FloorTabs({ floors, beds, units, floor, onFloor }: { floors: string[]; beds: any[]; units: any[]; floor: string; onFloor: (f: string) => void }) {
  return (
    <div className="tabs" role="tablist" aria-label="Étages">
      {floors.map((f) => {
        const codes = units.filter((u) => u.floor === f).map((u) => u.code);
        const free = beds.filter((b) => codes.includes(b.unit) && b.kind !== 'brancard' && isFree(b)).length;
        return (
          <button key={f} role="tab" aria-selected={floor === f} className={floor === f ? 'on' : ''} onClick={() => onFloor(f)}>
            <Icon name="map" size={15} />{floorShort(f)}<span className={`badge ${floor === f ? '' : 'ok'}`} style={floor === f ? { background: 'rgba(255,255,255,.18)', color: '#fff' } : undefined}>{free} libres</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Plan and grid (shared by the beds page and the bed picker) ---------------- */

type View = { pick?: boolean; selectable?: (b: any) => boolean; sel: string | null; onSel: (id: string) => void };

function BedGrid({ beds, rooms, sel, onSel, pick, selectable }: { beds: any[]; rooms: any[] } & View) {
  const groups = rooms.map((r) => ({ key: r.id, label: r.label, beds: beds.filter((b) => b.room_id === r.id) })).filter((g) => g.beds.length);
  const loose = beds.filter((b) => !b.room_id);
  if (loose.length) groups.push({ key: 'loose', label: 'Brancards · couloir', beds: loose });
  return (
    <div className="rooms">
      {groups.map((g) => (
        <div key={g.key} className="room">
          <div className="room-t">{g.label}</div>
          <div className="beds">
            {g.beds.map((b) => {
              const ok = !pick || selectable?.(b);
              return (
                <button key={b.id} className={`bedtile ${closed(b) ? 'closed' : ''} ${sel === b.id ? 'sel' : ''}`} disabled={!ok}
                  style={{ background: BED_COLOR[b.status], opacity: ok ? 1 : 0.28 }} onClick={() => onSel(b.id)}
                  aria-label={`${b.label} : ${closed(b) ? CAPACITY_LABEL[b.capacity_state] : BED_LABEL[b.status]}${pick && ok && !b.canPlace ? ' (sur demande)' : ''}`}>
                  <b>{tileLabel(b)}</b>
                  <span>{closed(b) ? 'Fermé' : b.occupant ? initials(b.occupant.name) : BED_LABEL[b.status].split(' ')[0]}</span>
                  {pick && ok && !b.canPlace ? <Icon name="lock" size={13} className="dev" /> : b.conflict ? <span className="flag">!</span> : b.devices?.length ? <Icon name="radio" size={13} className="dev" /> : null}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function BedMap({ beds, rooms, unit, sel, onSel, pick, selectable }: { beds: any[]; rooms: any[]; unit: string } & View) {
  return (
    <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
      <svg className="map" viewBox="0 0 1000 500" role="img" aria-label={`Plan de l'unité ${unit}`} style={{ minWidth: 640 }}>
        <defs><pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#cbd5e1" /><line x1="0" y1="0" x2="0" y2="8" stroke="#b6c2d1" strokeWidth="4" /></pattern></defs>
        <rect x="10" y="200" width="980" height="95" rx="10" fill="#eef3f8" />
        <text x="500" y="252" textAnchor="middle" fill="#94a3b8" fontSize="13" fontWeight="600">{unit === 'URG' ? 'Couloir des urgences' : 'Couloir'}</text>
        {rooms.map((r) => (
          <g key={r.id}><rect x={r.x} y={r.y} width={r.w} height={r.h} rx="12" fill="#fff" stroke="#dbe3ec" /><text x={r.x + 10} y={r.y + 20} fontSize="12" fill="#64748b" fontWeight="700">{r.label}</text></g>
        ))}
        {beds.map((b) => {
          const w = b.kind === 'brancard' ? 80 : 60, h = b.kind === 'brancard' ? 34 : 90;
          const ok = !pick || selectable?.(b);
          const locked = pick && ok && !b.canPlace;
          return (
            <g key={b.id} onClick={() => ok && onSel(b.id)} style={{ cursor: ok ? 'pointer' : 'default', opacity: ok ? 1 : 0.28 }} role="button" aria-label={b.label}>
              <rect x={b.x} y={b.y} width={w} height={h} rx="9" fill={closed(b) ? 'url(#hatch)' : BED_COLOR[b.status]} stroke={sel === b.id ? '#0f172a' : b.conflict ? '#7f1d1d' : 'none'} strokeWidth={sel === b.id ? 4 : b.conflict ? 3 : 0} />
              <text x={b.x + w / 2} y={b.y + (b.kind === 'brancard' ? 21 : 36)} textAnchor="middle" fontSize="11" fill="#fff" fontWeight="700">{b.kind === 'brancard' ? b.label.replace('Brancard', 'Br.') : tileLabel(b)}</text>
              {b.occupant && b.kind !== 'brancard' && <text x={b.x + w / 2} y={b.y + 58} textAnchor="middle" fontSize="12" fill="#fff">{initials(b.occupant.name)}</text>}
              {locked && <text x={b.x + w / 2} y={b.y + 76} textAnchor="middle" fontSize="13" fill="#fff">🔒</text>}
              {!pick && b.devices?.length > 0 && <circle cx={b.x + w - 8} cy={b.y + 8} r="5" fill="#fff" stroke="#0e7490" strokeWidth="2"><title>Dispositif connecté</title></circle>}
              {b.conflict && !pick && <text x={b.x + 6} y={b.y + 16} fontSize="14" fill="#fff" fontWeight="900">!</text>}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Legend({ pick }: { pick?: boolean }) {
  return (
    <div className="legend" style={{ marginTop: 10 }}>
      {Object.entries(BED_LABEL).map(([k, l]) => <span key={k}><i style={{ background: BED_COLOR[k] }} />{l}</span>)}
      <span><i style={{ background: '#b6c2d1' }} />Fermé</span>
      {pick && <span><Icon name="lock" size={12} /> Autre unité : sur demande</span>}
    </div>
  );
}

/** One floor: every unit of that floor, each with its plan (or grid). */
function FloorView({ floor, units, beds, rooms, view, ...v }: { floor: string; units: any[]; beds: any[]; rooms: any[]; view: 'plan' | 'grille' } & View) {
  const onFloor = units.filter((u) => u.floor === floor);
  return (
    <>
      {onFloor.map((u) => {
        const ub = beds.filter((b) => b.unit === u.code);
        const free = ub.filter((b) => b.kind !== 'brancard' && isFree(b)).length;
        const own = ub.some((b) => b.canPlace);
        return (
          <section key={u.code} style={{ marginBottom: 18 }}>
            <div className="row" style={{ marginBottom: 8 }}>
              <b>{u.name}</b>
              <span className="badge ok">{free} libre{free > 1 ? 's' : ''}</span>
              {v.pick && <span className={`badge ${own ? 'brand' : ''}`}><Icon name={own ? 'check' : 'lock'} size={12} />{own ? 'Placement direct' : 'Sur demande'}</span>}
            </div>
            {view === 'plan' && <div className="xs muted only-mobile" style={{ marginBottom: 6 }}>↔ Glissez le plan pour voir toute l'unité</div>}
            {view === 'plan'
              ? <BedMap beds={ub} rooms={rooms.filter((r) => r.unit === u.code)} unit={u.code} {...v} />
              : <BedGrid beds={ub} rooms={rooms.filter((r) => r.unit === u.code)} {...v} />}
          </section>
        );
      })}
    </>
  );
}

/* ---------------- Beds page ---------------- */

export function BedsPage({ me }: { me: Me }) {
  const [tick, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  useEffect(() => { const t = setInterval(refresh, 15_000); return () => clearInterval(t); }, []);
  const cap = useApi<any>('/api/beds/capacity', [tick]);
  const units = useApi<any[]>('/api/units');
  const beds = useApi<any[]>('/api/beds', [tick]);
  const rooms = useApi<any[]>('/api/rooms');
  const desktop = useIsDesktop();
  const floors = useMemo(() => floorsOf(units.data ?? []), [units.data]);
  const myFloor = units.data?.find((u) => u.code === me.unit)?.floor;
  const [floor, setFloor] = useState<string | null>(null);
  const [fleet, setFleet] = useState(false);
  const [flow, setFlow] = useState(false);
  const [view, setView] = useState<'plan' | 'grille'>(desktop ? 'plan' : 'grille');
  const [sel, setSel] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const current = floor ?? myFloor ?? floors[0];
  const bed = beds.data?.find((b) => b.id === sel);
  const totals = cap.data?.units.reduce((a: any, u: any) => ({ libres: a.libres + u.libres, ouverts: a.ouverts + u.ouverts, fermes: a.fermes + u.fermesPersonnel + u.fermesTravaux, aVenir: a.aVenir + u.disponiblesPrevisionnels }), { libres: 0, ouverts: 0, fermes: 0, aVenir: 0 });
  const publish = () => run(async () => { await api('/api/beds/publish-ror', 'POST', {}); toast('Disponibilités publiées au ROR (simulé)'); refresh(); });
  const reload = () => { refresh(); void beds.reload(); };
  const panel = bed && <BedPanel me={me} bed={bed} bare={!desktop} onChange={reload} />;
  return (
    <>
      <PageHeader title="Lits et flux" sub={<>Le dossier fait foi pour l'occupation ; boutons et balises signalent départ, nettoyage et position.{cap.data?.turnaroundMinutes != null && <> Départ → lit prêt : <b>{cap.data.turnaroundMinutes} min</b> en moyenne.</>}</>}
        actions={<><button className={`btn ${flow ? 'primary' : 'ghost'}`} onClick={() => { setFlow(!flow); setFleet(false); }}><Icon name="send" size={18} />Demandes et prévisions</button>{can(me, 'bed.manage') && <button className="btn ghost" disabled={busy} onClick={publish}><Icon name="refresh" size={18} />Republier au ROR</button>}{can(me, 'device.manage') && <button className={`btn ${fleet ? 'primary' : 'ghost'}`} onClick={() => { setFleet(!fleet); setFlow(false); }}><Icon name="radio" size={18} />Flotte connectée</button>}</>} />
      {totals && (
        <div className="stats">
          <div className="stat ok"><span className="ic"><Icon name="bed" size={18} /></span><div className="v">{totals.libres}</div><div className="l">lits libres sur {totals.ouverts} ouverts</div></div>
          <div className="stat warn"><span className="ic"><Icon name="clock" size={18} /></span><div className="v">{totals.aVenir}</div><div className="l">disponibles prochainement</div></div>
          <div className="stat"><span className="ic"><Icon name="lock" size={18} /></span><div className="v">{totals.fermes}</div><div className="l">lits fermés</div></div>
          <div className="stat accent"><span className="ic"><Icon name="map" size={18} /></span><div className="v">{floors.length}</div><div className="l">étages · {units.data?.length ?? 0} unités</div></div>
        </div>
      )}
      {flow && beds.data ? <BedFlow me={me} beds={beds.data} tick={tick} onChange={reload} /> : fleet ? <Fleet tick={tick} onChange={refresh} /> : !beds.data || !rooms.data || !units.data ? <Spinner /> : (
        <>
          <div className="floorbar">
            <div className="floors"><FloorTabs floors={floors} beds={beds.data} units={units.data} floor={current} onFloor={(f) => { setFloor(f); setSel(null); }} /></div>
            <div className="seg">
              <button className={view === 'plan' ? 'on' : ''} onClick={() => setView('plan')}><Icon name="map" size={16} />Plan</button>
              <button className={view === 'grille' ? 'on' : ''} onClick={() => setView('grille')}><Icon name="grid" size={16} />Grille</button>
            </div>
          </div>
          <div className={desktop && bed ? 'grid-side' : ''}>
            <div>
              <FloorView floor={current} units={units.data} beds={beds.data} rooms={rooms.data} view={view} sel={sel} onSel={setSel} />
              <Legend />
            </div>
            {desktop && bed && <div style={{ position: 'sticky', top: 16, alignSelf: 'start' }}>{panel}</div>}
          </div>
          {!desktop && bed && <Modal title={bed.label} onClose={() => setSel(null)}>{panel}</Modal>}
        </>
      )}
    </>
  );
}

/* ---------------- Bed picker (from a patient's stay) ---------------- */

export function BedPicker({ me, encounter, patientName, onClose, onDone }: { me: Me; encounter: { id: string; unit: string; bedId: string | null }; patientName: string; onClose: () => void; onDone: () => void }) {
  const units = useApi<any[]>('/api/units');
  const beds = useApi<any[]>('/api/beds');
  const rooms = useApi<any[]>('/api/rooms');
  const desktop = useIsDesktop();
  const floors = useMemo(() => floorsOf(units.data ?? []), [units.data]);
  const startFloor = units.data?.find((u) => u.code === (me.unit ?? encounter.unit))?.floor ?? units.data?.find((u) => u.code === encounter.unit)?.floor;
  const [floor, setFloor] = useState<string | null>(null);
  const [view, setView] = useState<'plan' | 'grille'>('plan');
  const [sel, setSel] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const current = floor ?? startFloor ?? floors[0];
  const bed = beds.data?.find((b) => b.id === sel);
  const unitOf = (code: string) => units.data?.find((u) => u.code === code);
  const selectable = (b: any) => isFree(b) && b.id !== encounter.bedId && (b.canPlace || b.canRequest);
  const place = () => run(async () => {
    await api(`/api/encounters/${encounter.id}/bed`, 'POST', { bedId: bed.id });
    toast(`${patientName} installé(e) : ${bedPlace(bed, unitOf(bed.unit))}`);
    onDone();
  });
  const request = () => run(async () => {
    await api(`/api/encounters/${encounter.id}/bed-request`, 'POST', { bedId: bed.id });
    toast('Lit réservé : demande envoyée au gestionnaire de lits');
    onDone();
  });
  const anyRight = beds.data?.some((b) => b.canPlace || b.canRequest);
  return (
    <Modal title={`Choisir un lit — ${patientName}`} onClose={onClose}>
      {!beds.data || !rooms.data || !units.data ? <Spinner /> : !anyRight ? (
        <div className="alert warn"><Icon name="lock" /><div>Votre rôle ne permet pas d'installer un patient. Le placement est fait par l'unité de soins ou le gestionnaire de lits.</div></div>
      ) : (
        <>
          <p className="small muted" style={{ marginTop: 0 }}>Choisissez l'étage puis un lit libre sur le plan. Vous installez directement dans votre unité{me.unit ? ` (${unitOf(me.unit)?.name ?? me.unit})` : ''} ; ailleurs, le lit est réservé et la demande part au gestionnaire de lits.</p>
          <div className="floorbar">
            <div className="floors"><FloorTabs floors={floors} beds={beds.data} units={units.data} floor={current} onFloor={(f) => { setFloor(f); setSel(null); }} /></div>
            <div className="seg">
              <button className={view === 'plan' ? 'on' : ''} onClick={() => setView('plan')} aria-label="Plan"><Icon name="map" size={16} />{desktop && 'Plan'}</button>
              <button className={view === 'grille' ? 'on' : ''} onClick={() => setView('grille')} aria-label="Grille"><Icon name="grid" size={16} />{desktop && 'Grille'}</button>
            </div>
          </div>
          <FloorView floor={current} units={units.data} beds={beds.data} rooms={rooms.data} view={view} pick selectable={selectable} sel={sel} onSel={setSel} />
          <Legend pick />
          <div className="actionbar" style={{ bottom: 0, marginTop: 14, flexDirection: 'column', alignItems: 'stretch' }}>
            {bed ? (
              <>
                <div className="row" style={{ gap: 8, padding: '2px 4px' }}>
                  <Icon name="pin" size={18} />
                  <div style={{ flex: 1, minWidth: 0 }}><b>{bedPlace(bed, unitOf(bed.unit))}</b>{!bed.canPlace && <div className="xs muted">Unité différente de la vôtre : le lit sera réservé et la demande validée par le gestionnaire de lits ou l'unité.</div>}</div>
                </div>
                {bed.canPlace
                  ? <button className="btn primary" disabled={busy} onClick={place}><Icon name="check" size={18} />Installer {patientName.split(' ')[0]} ici</button>
                  : <button className="btn ai" disabled={busy} onClick={request}><Icon name="send" size={18} />Demander ce lit</button>}
              </>
            ) : <div className="small muted" style={{ padding: '8px 6px', textAlign: 'center' }}>Touchez un lit libre sur le plan.</div>}
          </div>
        </>
      )}
    </Modal>
  );
}

function BedPanel({ me, bed, onChange, bare }: { me: Me; bed: any; onChange: () => void; bare?: boolean }) {
  const ev = useApi<any[]>(`/api/beds/${bed.id}/events`, [bed.status, bed.capacity_state, bed.conflict, bed.zone]);
  const waiting = useApi<any[]>(can(me, 'bed.update') && bed.status === 'libre' ? '/api/encounters' : null, [bed.id]);
  const [enc, setEnc] = useState('');
  const [zone, setZone] = useState('');
  const { busy, run } = useBusy();
  const act = (fn: () => Promise<unknown>, msg: string) => run(async () => { await fn(); if (msg) toast(msg); onChange(); void ev.reload(); });
  const button = bed.devices?.find((d: any) => d.kind === 'bouton_lit');
  const tag = bed.devices?.find((d: any) => d.kind === 'balise_ble');
  const unplaced = (waiting.data ?? []).filter((e) => !e.bedId);
  const status = closed(bed) ? CAPACITY_LABEL[bed.capacity_state] : BED_LABEL[bed.status];
  const badge = <span className="badge" style={{ background: closed(bed) ? '#e2e8f0' : BED_COLOR[bed.status], color: closed(bed) ? '#334155' : '#fff' }}>{status}</span>;
  const content = (
    <>
      <dl className="kv">
        <dt>Type</dt><dd>{bed.kind}</dd>
        <dt>Capacité</dt><dd>{CAPACITY_LABEL[bed.capacity_state]}</dd>
        <dt>Depuis</dt><dd>{since(bed.status_since)}</dd>
        {bed.zone && <><dt>Position (balise)</dt><dd><Icon name="pin" size={14} /> {bed.zone}</dd></>}
        <dt>{bed.status === 'reserve' ? 'Réservé pour' : 'Occupant'}</dt><dd>{bed.occupant ? <a href={`#/sejours/${bed.occupant.encounterId}`}>{bed.occupant.name} · {bed.occupant.ipp}</a> : '—'}</dd>
      </dl>
      {bed.conflict && <div className="alert danger"><Icon name="alert" /><div><b>Conflit :</b> {bed.conflict} {bed.occupant && <a href={`#/sejours/${bed.occupant.encounterId}`}>Ouvrir le séjour</a>}</div></div>}
      {bed.status === 'reserve' && bed.occupant && (
        <div className="alert info" style={{ display: 'block' }}>
          <div className="row" style={{ gap: 8 }}><Icon name="send" size={18} /><b>Demande de placement en attente</b></div>
          <div className="small" style={{ margin: '4px 0 10px' }}>Lit réservé pour <a href={`#/sejours/${bed.occupant.encounterId}`}>{bed.occupant.name}</a>. {bed.canPlace ? 'Validez si le lit convient, ou refusez pour le libérer.' : 'En attente de validation par le gestionnaire de lits ou l\'unité.'}</div>
          {bed.canPlace && (
            <div className="row">
              <button className="btn primary small" disabled={busy} onClick={() => act(() => api(`/api/encounters/${bed.occupant.encounterId}/bed`, 'POST', { bedId: bed.id }), 'Placement validé : patient installé')}><Icon name="check" size={16} />Valider l'installation</button>
              <button className="btn ghost small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/status`, 'POST', { status: 'libre' }), 'Demande refusée : lit libéré')}>Refuser</button>
            </div>
          )}
        </div>
      )}
      <h3>Actions</h3>
      {!bed.canPlace && <p className="xs muted" style={{ marginTop: 0 }}><Icon name="lock" size={12} /> Lit d'une autre unité : actions réservées à cette unité et au gestionnaire de lits.</p>}
      <div className="row">
        {bed.canPlace && bed.status === 'libre' && !closed(bed) && <button className="btn soft small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/status`, 'POST', { status: 'reserve' }), 'Lit réservé')}>Réserver</button>}
        {bed.canPlace && bed.status === 'reserve' && !bed.occupant && <button className="btn soft small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/status`, 'POST', { status: 'libre' }), 'Réservation annulée')}>Annuler la réservation</button>}
        {bed.canPlace && bed.status === 'libere' && <button className="btn soft small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/status`, 'POST', { status: 'nettoyage' }), 'Nettoyage commencé')}><Icon name="broom" size={16} />Nettoyage commencé</button>}
        {bed.canPlace && bed.status === 'nettoyage' && <button className="btn soft small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/status`, 'POST', { status: 'libre' }), 'Lit prêt')}><Icon name="check" size={16} />Nettoyage terminé</button>}
        {can(me, 'bed.manage') && bed.status === 'libre' && (closed(bed)
          ? <button className="btn soft small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/capacity`, 'POST', { state: 'ouvert' }), 'Lit rouvert')}>Rouvrir</button>
          : <button className="btn ghost small" disabled={busy} onClick={() => act(() => api(`/api/beds/${bed.id}/capacity`, 'POST', { state: 'ferme_personnel', reason: 'Effectif insuffisant' }), 'Lit fermé (personnel)')}>Fermer (personnel)</button>)}
      </div>
      {bed.canPlace && bed.status === 'libre' && !closed(bed) && unplaced.length > 0 && (
        <div className="stack" style={{ marginTop: 12 }}>
          <select value={enc} onChange={(e) => setEnc(e.target.value)}>
            <option value="">Installer un patient sans lit…</option>
            {unplaced.map((e) => <option key={e.id} value={e.id}>{e.patient.name} ({e.unit}, {since(e.arrivalAt)})</option>)}
          </select>
          <button className="btn" disabled={!enc || busy} onClick={() => act(() => api(`/api/encounters/${enc}/bed`, 'POST', { bedId: bed.id }), 'Patient installé')}>Installer</button>
        </div>
      )}
      {(button || tag) && (
        <>
          <h3>Dispositifs connectés (simulés)</h3>
          {button && (
            <div className="stack">
              <div className="small muted"><Icon name="radio" size={14} /> Bouton <span className="mono">{button.serial}</span> · <Icon name="battery" size={14} /> {button.battery ?? '—'} % · vu il y a {since(button.last_seen)}</div>
              <button className="btn primary" disabled={busy} title="Appui physique : patient parti → nettoyage commencé → nettoyage terminé" onClick={() => act(async () => {
                const r = await api<any>(`/api/sim/${button.serial}/press`, 'POST', {});
                toast(({ libere: 'Signal : patient parti', nettoyage: 'Signal : nettoyage commencé', libre: 'Signal : lit prêt', conflit: 'Conflit détecté : tâche créée pour le gestionnaire de lits', ignore: 'Appui ignoré (lit déjà libre)' } as Record<string, string>)[r.action] ?? r.action);
              }, '')}><Icon name="radio" size={18} />Appuyer sur le bouton du lit</button>
            </div>
          )}
          {tag && can(me, 'device.manage') && (
            <div className="stack" style={{ marginTop: 10 }}>
              <div className="small muted"><Icon name="pin" size={14} /> Balise <span className="mono">{tag.serial}</span></div>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <select value={zone} onChange={(e) => setZone(e.target.value)}><option value="">Nouvelle zone…</option>{['Couloir urgences', 'Box 3', 'Radiologie', 'Bloc opératoire', 'Ascenseur B', 'Médecine – 1er étage'].map((z) => <option key={z}>{z}</option>)}</select>
                <button className="btn" disabled={!zone || busy} onClick={() => act(() => api(`/api/sim/${tag.serial}/zone`, 'POST', { zone }), 'Position mise à jour')}>Signaler</button>
              </div>
            </div>
          )}
        </>
      )}
      <h3>Historique</h3>
      <div style={{ maxHeight: 260, overflow: 'auto' }}>
        {ev.data?.map((x) => (
          <div key={x.id} className="small" style={{ padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
            <div>{x.from_status !== x.to_status ? `${BED_LABEL[x.from_status] ?? CAPACITY_LABEL[x.from_status] ?? x.from_status} → ${BED_LABEL[x.to_status] ?? CAPACITY_LABEL[x.to_status] ?? x.to_status}` : 'Signal'} <span className="badge">{x.source}</span></div>
            <div className="xs muted">{fmtDateTime(x.at)}{x.detail ? ` · ${x.detail}` : ''}</div>
          </div>
        ))}
      </div>
    </>
  );
  return bare ? <div><div style={{ marginBottom: 10 }}>{badge}</div>{content}</div> : <Card title={bed.label} icon="bed" actions={badge}>{content}</Card>;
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
    <div className="grid-side">
      <div>
        <Card title="Flotte de dispositifs" icon="radio" flush>
          <p className="small muted" style={{ padding: '0 16px' }}>Un bouton par lit (départ, nettoyage) et des balises BLE sur les brancards : précision à la pièce, le GPS ne fonctionnant pas en intérieur. Chaque message est signé (HMAC-SHA256) avec horodatage et anti-rejeu.</p>
          <RTable rows={devices.data ?? []} rowKey={(d) => d.id} empty="Aucun dispositif."
            cols={[
              { label: 'Dispositif', primary: true, render: (d) => <div className="row" style={{ gap: 8 }}><Icon name={d.kind === 'bouton_lit' ? 'radio' : 'pin'} size={16} /><b className="mono">{d.serial}</b><span className={`badge ${d.status === 'appaire' ? 'ok' : d.status === 'en_attente' ? 'warn' : ''}`}>{d.status === 'appaire' ? 'appairé' : d.status === 'en_attente' ? 'en attente' : 'retiré'}</span></div> },
              { label: 'Type', render: (d) => (d.kind === 'bouton_lit' ? 'Bouton de lit' : 'Balise BLE') },
              { label: 'Lit', render: (d) => d.bed_id ?? '—' },
              { label: 'Batterie', render: (d) => (d.battery != null ? `${d.battery} %` : '—') },
              { label: 'Dernier signal', render: (d) => (d.last_seen ? `il y a ${since(d.last_seen)}` : '—') },
              { label: '', render: (d) => d.status === 'appaire' ? <button className="btn ghost small" disabled={busy} onClick={() => run(async () => { await api(`/api/devices/${d.serial}/unpair`, 'POST', {}); toast('Dispositif retiré de la flotte'); reload(); })}>Retirer</button> : null },
            ]} />
        </Card>
        <Card title="Appairer un dispositif" icon="plus">
          {pending.length ? (
            <div className="form">
              <Field label="Dispositif en attente"><select value={pair.serial} onChange={(e) => setPair({ ...pair, serial: e.target.value })}><option value="">—</option>{pending.map((d) => <option key={d.serial} value={d.serial}>{d.serial} ({d.kind})</option>)}</select></Field>
              <Field label="Code affiché par le dispositif"><input inputMode="numeric" value={pair.code} onChange={(e) => setPair({ ...pair, code: e.target.value })} maxLength={6} /></Field>
              <Field label="Lit"><select value={pair.bedId} onChange={(e) => setPair({ ...pair, bedId: e.target.value })}><option value="">—</option>{beds.data?.map((b) => <option key={b.id} value={b.id}>{b.unit} · {b.label}</option>)}</select></Field>
              <button className="btn primary wide" disabled={busy || !pair.serial || pair.code.length !== 6 || !pair.bedId} onClick={() => run(async () => {
                await api('/api/devices/pair-confirm', 'POST', pair);
                await api(`/api/sim/${pair.serial}/collect`, 'POST', {}).catch(() => undefined);
                toast('Dispositif appairé et provisionné');
                setPair({ serial: '', code: '', bedId: '' });
                reload();
              })}>Appairer</button>
            </div>
          ) : <Empty icon="radio">Aucun dispositif en mode appairage. Allumez-en un dans le simulateur.</Empty>}
        </Card>
      </div>
      <Card title="Simulateur de matériel" icon="zap">
        <p className="small muted">Remplace le matériel pendant la preuve de concept : il signe ses messages comme le micrologiciel, donc toute la chaîne de sécurité côté serveur est réellement testée.</p>
        <div className="row">
          <button className="btn soft small" disabled={busy} onClick={() => run(async () => { await api('/api/sim/power-on', 'POST', { kind: 'bouton_lit' }); reload(); })}><Icon name="plus" size={16} />Nouveau bouton</button>
          <button className="btn soft small" disabled={busy} onClick={() => run(async () => { await api('/api/sim/power-on', 'POST', { kind: 'balise_ble' }); reload(); })}><Icon name="plus" size={16} />Nouvelle balise</button>
        </div>
        <div className="list" style={{ marginTop: 8 }}>
          {sims.data?.map((s) => (
            <ListItem key={s.serial} icon={s.kind === 'bouton_lit' ? 'radio' : 'pin'} title={<span className="mono">{s.serial}</span>}
              sub={s.provisioned ? 'Provisionné' : 'Code affiché sur l\'écran du dispositif'}
              meta={s.provisioned ? <span className="badge ok">prêt</span> : <><span className="device-screen">{s.code}</span><button className="btn ghost small" onClick={() => setPair({ ...pair, serial: s.serial, code: s.code ?? '' })}>Utiliser</button></>} />
          ))}
        </div>
        <p className="xs muted" style={{ marginTop: 10 }}>Matériel cible : bouton BLE ou LoRa à pile, 3 états (patient parti, nettoyage commencé, terminé) ; balise BLE de précision pièce (2 à 5 m) sur les brancards.</p>
      </Card>
    </div>
  );
}
