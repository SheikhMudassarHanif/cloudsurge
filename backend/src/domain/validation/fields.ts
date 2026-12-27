/** NHS numbers carry a modulus 11 check digit, which catches most typing errors. */
export function normaliseNhsNumber(input: string): string | null {
  const n = input.replace(/[\s-]/g, '');
  if (!/^\d{10}$/.test(n)) return null;
  const sum = [...n.slice(0, 9)].reduce((s, d, i) => s + Number(d) * (10 - i), 0);
  const check = (11 - (sum % 11)) % 11;
  return check !== 10 && check === Number(n[9]) ? n : null;
}

export type DateOrder = 'DMY' | 'MDY' | 'ISO';

/** Strict parse to YYYY-MM-DD. The order comes from the lab, never guessed from the value. */
export function parseDate(input: string, order: DateOrder): string | null {
  const s = input.trim();
  const m =
    order === 'ISO'
      ? /^(\d{4})-(\d{2})-(\d{2})(?:T([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/.exec(s)
      : /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (!m) return null;
  const [year, month, day] =
    order === 'ISO' ? [m[1], m[2], m[3]] : order === 'DMY' ? [m[3], m[2], m[1]] : [m[3], m[1], m[2]];
  const d = new Date(Date.UTC(+year, +month - 1, +day));
  // Date() silently rolls 31 November into December, so compare the parts back
  if (d.getUTCMonth() !== +month - 1 || d.getUTCDate() !== +day) return null;
  return `${year}-${month}-${day}`;
}

/** Accepts plain numbers, "<0.1", ">300" and well-formed thousands separators ("1,250"). */
export function parseValue(input: string): { comparator: '' | '<' | '<=' | '>' | '>='; value: number } | null {
  const m = /^(<=|>=|<|>)?\s*(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)$/.exec(input.trim());
  if (!m) return null;
  return { comparator: (m[1] ?? '') as '' | '<' | '<=' | '>' | '>=', value: Number(m[2].replace(/,/g, '')) };
}

const clean = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim();
const titleCase = (s: string) =>
  s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase()) : s;

export function displayName(given: string, family: string): string {
  return [clean(given), titleCase(clean(family))].filter(Boolean).join(' ');
}
/** Order- and case-insensitive key, used only to detect that two names disagree. */
export const nameKey = (name: string) => clean(name).toLowerCase().split(/[\s,]+/).sort().join(' ');
