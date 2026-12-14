/** Paris wall-clock helpers: the servers run in UTC, hospital rules follow local time. */
const offsetMin = (d: Date) =>
  (Date.parse(d.toLocaleString('en-US', { timeZone: 'Europe/Paris' })) - Date.parse(d.toLocaleString('en-US', { timeZone: 'UTC' }))) / 60000;

/** ISO instant of a Paris wall-clock time on a given day (YYYY-MM-DD). */
export function parisISO(day: string, hour: number, minute = 0) {
  const [y, m, d] = day.split('-').map(Number);
  const guess = new Date(Date.UTC(y, m - 1, d, hour, minute));
  return new Date(guess.getTime() - offsetMin(guess) * 60000).toISOString();
}

/** Paris calendar day (YYYY-MM-DD) of an instant. */
export const parisDay = (d: Date | string = new Date()) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Europe/Paris' });

/** Paris hour (0-23, decimal minutes) of an instant. */
export function parisHour(d: Date | string) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(d));
  return Number(p.find((x) => x.type === 'hour')!.value) + Number(p.find((x) => x.type === 'minute')!.value) / 60;
}

export const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
/** 0 = Sunday … 6 = Saturday, for a calendar day. */
export const weekday = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
export const frDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
