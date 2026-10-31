/** Allow-listed functions of the expression language (expr.ts) and their value coercions. */

/** Allow-listed functions. All are pure and total (never throw on bad input). */

export const EXPRESSION_FUNCTIONS: Record<
  string,
  (...args: unknown[]) => unknown
> = {
  round: (x, d) => {
    const n = num(x);
    const digits = clampInt(d, 0, 10, 0);
    const f = 10 ** digits;
    return Math.round(n * f) / f;
  },
  fixed: (x, d) => {
    const n = Number(x);
    if (!Number.isFinite(n)) return '';
    return n.toFixed(clampInt(d, 0, 10, 0));
  },
  floor: (x) => Math.floor(num(x)),
  ceil: (x) => Math.ceil(num(x)),
  abs: (x) => Math.abs(num(x)),
  min: (...xs) => Math.min(...xs.map(num)),
  max: (...xs) => Math.max(...xs.map(num)),
  clamp: (x, lo, hi) => Math.min(num(hi), Math.max(num(lo), num(x))),
  /** Linear map of x from [inMin,inMax] to [outMin,outMax], clamped. */
  scale: (x, inMin, inMax, outMin, outMax) => {
    const a = num(inMin);
    const b = num(inMax);
    if (a === b) return num(outMin);
    const t = Math.min(1, Math.max(0, (num(x) - a) / (b - a)));
    return num(outMin) + t * (num(outMax) - num(outMin));
  },
  /** Percent (0..100) of x within [lo,hi], clamped. */
  pct: (x, lo, hi) => {
    const a = num(lo);
    const b = num(hi);
    if (a === b) return 0;
    return Math.min(100, Math.max(0, ((num(x) - a) / (b - a)) * 100));
  },
  if: (c, a, b) => (truthy(c) ? a : b),
  concat: (...xs) =>
    xs.map((x) => (x === null || x === undefined ? '' : String(x))).join(''),
  str: (x) =>
    x === null || x === undefined ? '' : typeof x === 'object' ? '' : String(x),
  num: (x) => num(x),
  bool: (x) => truthy(x),
  upper: (x) => str(x).toUpperCase(),
  lower: (x) => str(x).toLowerCase(),
  len: (x) => (typeof x === 'string' || Array.isArray(x) ? x.length : 0),
  /** Number formatted with decimals and an optional unit: format(12.345, 1, 'bar') → "12.3 bar". */
  format: (x, d, unit) => {
    const n = Number(x);
    if (x === null || x === undefined || x === '' || !Number.isFinite(n))
      return '—';
    const text = n.toFixed(clampInt(d, 0, 10, 0));
    return unit === undefined || unit === null || unit === ''
      ? text
      : `${text} ${str(unit)}`;
  },
  /** Picks a value by key from alternating key/value arguments: pick(state, 'run', '#0f0', 'stop', '#999', fallback). */
  pick: (key, ...pairs) => {
    for (let i = 0; i + 1 < pairs.length; i += 2)
      if (looseEquals(key, pairs[i])) return pairs[i + 1];
    return pairs.length % 2 === 1 ? pairs[pairs.length - 1] : null;
  },
  isGood: (q) => q === 'good',
};
export function num(x: unknown): number {
  if (typeof x === 'number') return Number.isFinite(x) ? x : 0;
  if (typeof x === 'boolean') return x ? 1 : 0;
  if (typeof x === 'string' && x.trim() !== '') {
    const n = Number(x);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}
export function str(x: unknown): string {
  return x === null || x === undefined || typeof x === 'object'
    ? ''
    : String(x);
}
export function clampInt(
  x: unknown,
  lo: number,
  hi: number,
  fallback: number,
): number {
  const n =
    typeof x === 'number' && Number.isFinite(x) ? Math.trunc(x) : fallback;
  return Math.min(hi, Math.max(lo, n));
}
export function truthy(x: unknown): boolean {
  if (Array.isArray(x)) return x.length > 0;
  return Boolean(x);
}
export function looseEquals(a: unknown, b: unknown): boolean {
  if (typeof a === 'boolean' && typeof b === 'number') return Number(a) === b;
  if (typeof b === 'boolean' && typeof a === 'number') return a === Number(b);
  if (typeof a === 'string' && typeof b === 'number')
    return a.trim() !== '' && Number(a) === b;
  if (typeof b === 'string' && typeof a === 'number')
    return b.trim() !== '' && Number(b) === a;
  return (
    a === b ||
    (a === null && b === undefined) ||
    (a === undefined && b === null)
  );
}
