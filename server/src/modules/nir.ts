/** French social security number (NIR) helpers. Corsica 2A/2B are handled per INSEE rules. */
export function nirKey(nir13: string): string {
  const n = BigInt(nir13.toUpperCase().replace('2A', '19').replace('2B', '18'));
  return String(97n - (n % 97n)).padStart(2, '0');
}

export function isValidNir(nir: string): boolean {
  const s = nir.replace(/\s/g, '').toUpperCase();
  if (!/^[12378][0-9]{4}(2A|2B|[0-9]{2})[0-9]{6}[0-9]{2}$/.test(s)) return false;
  return nirKey(s.slice(0, 13)) === s.slice(13);
}

export function formatNir(nir: string): string {
  const s = nir.replace(/\s/g, '');
  return `${s[0]} ${s.slice(1, 3)} ${s.slice(3, 5)} ${s.slice(5, 7)} ${s.slice(7, 10)} ${s.slice(10, 13)} ${s.slice(13)}`;
}

export function makeNir(sex: 'M' | 'F', birthDate: string, dept: string, commune: string, order: string): string {
  const base = `${sex === 'M' ? 1 : 2}${birthDate.slice(2, 4)}${birthDate.slice(5, 7)}${dept}${commune}${order}`;
  return base + nirKey(base);
}
