import type { CSSProperties } from 'react';

/** Stroke icon set (24×24 grid, drawn for this project). */
const P: Record<string, string[]> = {
  home: ['M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],
  users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M22 21v-2a4 4 0 0 0-3-3.87', 'M16 3.13a4 4 0 0 1 0 7.75'],
  user: ['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21a8 8 0 0 1 16 0'],
  userPlus: ['M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M2 21a8 8 0 0 1 14.5-4.6', 'M19 14v6', 'M16 17h6'],
  siren: ['M7 18v-6a5 5 0 0 1 10 0v6', 'M5 18h14v3H5z', 'M12 2v2', 'M4.2 5.2l1.4 1.4', 'M19.8 5.2l-1.4 1.4', 'M12 12v3'],
  stethoscope: ['M5 3H4v6a5 5 0 0 0 10 0V3h-1', 'M9 14v1a6 6 0 0 0 12 0v-2', 'M21 11a2 2 0 1 1-4 0 2 2 0 0 1 4 0z'],
  bed: ['M3 6v14', 'M3 15h18v5', 'M21 15v-3a3 3 0 0 0-3-3h-8v6', 'M7 12.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
  shield: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'M9 12l2 2 4-4'],
  sparkles: ['M12 3l1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6L5.5 9.5l4.7-1.9z', 'M19 15l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z', 'M5 3.5l.5 1.3 1.3.5-1.3.5L5 7.1l-.5-1.3-1.3-.5 1.3-.5z'],
  lock: ['M5 11h14v10H5z', 'M8 11V7a4 4 0 0 1 8 0v4', 'M12 15v2'],
  tasks: ['M9 3h6v3H9z', 'M7 4.5H5V21h14V4.5h-2', 'M8.5 13l2.5 2.5 4.5-5'],
  logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M21 21l-4.3-4.3'],
  plus: ['M12 5v14', 'M5 12h14'],
  chevronRight: ['M9 6l6 6-6 6'],
  chevronLeft: ['M15 6l-6 6 6 6'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  printer: ['M6 9V3h12v6', 'M6 17H4a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2', 'M7 14h10v7H7z'],
  file: ['M14 3H6v18h12V7z', 'M14 3v4h4', 'M9 13h6', 'M9 17h6'],
  check: ['M5 12.5l4.5 4.5L19 7'],
  alert: ['M12 3.5 2.5 20h19z', 'M12 10v4', 'M12 17v.5'],
  radio: ['M4.5 11.5a11 11 0 0 1 15 0', 'M7.8 15a6 6 0 0 1 8.4 0', 'M12 19.5v.01'],
  clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3 2'],
  grid: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  activity: ['M3 12h4l3 8 4-16 3 8h4'],
  card: ['M3 6h18v13H3z', 'M3 10.5h18', 'M7 15h4'],
  map: ['M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z', 'M9 4v14', 'M15 6v14'],
  list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3.5 6h.01', 'M3.5 12h.01', 'M3.5 18h.01'],
  send: ['M21 3 10 14', 'M21 3l-7 18-4-8-8-4z'],
  refresh: ['M20.5 12a8.5 8.5 0 1 1-2.6-6.1L20.5 8.5', 'M20.5 3.5v5h-5'],
  zap: ['M13 2 4 14h8l-1 8 9-12h-8z'],
  hospital: ['M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16', 'M2 21h20', 'M12 6.5v6', 'M9 9.5h6', 'M10 21v-4h4v4'],
  key: ['M15 9a4 4 0 1 1-8 0 4 4 0 0 1 8 0z', 'M14 12l7 7', 'M18 16l2-2', 'M16 14l1.5-1.5'],
  eye: ['M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  merge: ['M6 3v6a6 6 0 0 0 6 6h0a6 6 0 0 0 6-6V3', 'M12 15v6', 'M8.5 18.5 12 21l3.5-2.5'],
  broom: ['M14 3l-4.5 9', 'M6 12h8l2 9H4z', 'M8 16v3', 'M12 16v3'],
  door: ['M5 21V4a1 1 0 0 1 1-1h9l4 2v16', 'M3 21h18', 'M13 12v.01'],
  more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
  pin: ['M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z', 'M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'],
  battery: ['M3 8h15v8H3z', 'M21 11v2', 'M6 11h6v2H6z'],
  phone: ['M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z', 'M11 18h2'],
  message: ['M4 5h16v11H9l-5 4z', 'M8 9.5h8', 'M8 12.5h5'],
  scale: ['M12 3v18', 'M7 21h10', 'M4 7h16', 'M6 7l-3 7a3 3 0 0 0 6 0z', 'M18 7l-3 7a3 3 0 0 0 6 0z'],
  calendar: ['M4 5h16v16H4z', 'M4 10h16', 'M9 3v4', 'M15 3v4'],
  timer: ['M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M12 10v4l2 2', 'M10 2h4'],
  euro: ['M18 6.5A7 7 0 1 0 18 17.5', 'M4 10h10', 'M4 14h10'],
  scissors: ['M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M20 4 8.1 15.9', 'M14.5 14.5 20 20', 'M8.1 8.1 12 12'],
  truck: ['M2 6h12v10H2z', 'M14 10h4l3 3v3h-7', 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'],
  route: ['M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M8 17h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H16'],
  chart: ['M4 20V4', 'M4 20h16', 'M8 16v-5', 'M12 16V8', 'M16 16v-3'],
  droplet: ['M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z'],
  pill: ['M10.5 20.5a5 5 0 0 1-7-7l6-6a5 5 0 0 1 7 7z', 'M8.5 8.5l7 7'],
  scan: ['M4 8V5a1 1 0 0 1 1-1h3', 'M16 4h3a1 1 0 0 1 1 1v3', 'M20 16v3a1 1 0 0 1-1 1h-3', 'M8 20H5a1 1 0 0 1-1-1v-3', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  baby: ['M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M10.5 7h.01', 'M13.5 7h.01', 'M7 21v-3a5 5 0 0 1 10 0v3', 'M12 15v3'],
  mic: ['M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z', 'M5 11a7 7 0 0 0 14 0', 'M12 18v3'],
  ribbon: ['M12 3a4 4 0 0 0-4 4c0 3 4 7 4 7s4-4 4-7a4 4 0 0 0-4-4z', 'M9 13l-3 8 3-1.5L10.5 21 12 14', 'M15 13l3 8-3-1.5-1.5 1.5L12 14'],
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 20, style, className }: { name: IconName | string; size?: number; style?: CSSProperties; className?: string }) {
  const paths = P[name] ?? P.more;
  return (
    <svg className={`icon ${className ?? ''}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true">
      {paths.map((d, i) => <path key={i} d={d} />)}
    </svg>
  );
}
