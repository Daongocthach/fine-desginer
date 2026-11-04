/**
 * Resolution of bindings against live tag readings.
 */
import { evaluate, parseExpression } from './expr';
import type {
  Binding,
  BindingTransform,
  DocNode,
  JsonPrimitive,
  WriteMode,
} from './types';
import { MAX_WRITE_BIT } from './script-actions';

export type DataQuality =
  'good' | 'uncertain' | 'bad' | 'stale' | 'missing' | 'disconnected';

export interface TagReading {
  value: unknown;
  quality?: string;
  timestamp?: string;
}

export const STALE_AFTER_MS = 10_000;

export function normalizeQuality(
  reading: TagReading | undefined,
  now: number,
  connected = true,
): DataQuality {
  if (!connected) return 'disconnected';
  if (!reading) return 'missing';
  const raw = (reading.quality ?? 'GOOD').toUpperCase();
  if (raw.startsWith('BAD')) return 'bad';
  if (reading.timestamp) {
    const time = Date.parse(reading.timestamp);
    if (Number.isFinite(time) && now - time > STALE_AFTER_MS) return 'stale';
  }
  if (raw.startsWith('UNCERTAIN')) return 'uncertain';
  return 'good';
}

function comparable(value: unknown): number | string | boolean | null {
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const numeric = Number(value);
    return value.trim() !== '' && Number.isFinite(numeric) ? numeric : value;
  }
  return null;
}

function matches(
  value: unknown,
  rule: NonNullable<BindingTransform['rules']>[number],
): boolean {
  const left = comparable(value);
  const right = comparable(rule.value);
  if (left === null || right === null) return false;
  const l =
    typeof left === 'boolean' && typeof right === 'number'
      ? Number(left)
      : left;
  const r =
    typeof right === 'boolean' && typeof left === 'number'
      ? Number(right)
      : right;
  switch (rule.op) {
    case '==':
      return l === r;
    case '!=':
      return l !== r;
    case '>':
      return l > r;
    case '>=':
      return l >= r;
    case '<':
      return l < r;
    case '<=':
      return l <= r;
    default:
      return false;
  }
}

/** Same semantics as the legacy binding transform (kept for converted screens). */
export function applyTransform(
  value: unknown,
  transform: BindingTransform | undefined,
): unknown {
  if (!transform) return value;
  let next: unknown = value;
  if (typeof next === 'number') {
    let numeric = next;
    if (typeof transform.multiplier === 'number')
      numeric *= transform.multiplier;
    if (typeof transform.scale === 'number') numeric *= transform.scale;
    if (typeof transform.offset === 'number') numeric += transform.offset;
    if (typeof transform.min === 'number')
      numeric = Math.max(transform.min, numeric);
    if (typeof transform.max === 'number')
      numeric = Math.min(transform.max, numeric);
    if (
      typeof transform.decimals === 'number' &&
      transform.decimals >= 0 &&
      transform.decimals <= 10
    )
      numeric = Number(numeric.toFixed(transform.decimals));
    next = numeric;
  } else if (transform.invert === true && typeof next === 'boolean') {
    next = !next;
  }
  if (Array.isArray(transform.rules) && transform.rules.length > 0) {
    const rule = transform.rules.find(
      (candidate) => candidate && matches(next, candidate),
    );
    if (rule) return rule.result;
    if (transform.defaultResult !== undefined && transform.defaultResult !== '')
      return transform.defaultResult;
  }
  if (
    typeof transform.format === 'string' &&
    transform.format.includes('{value}')
  )
    return transform.format
      .split('{value}')
      .join(next === null || next === undefined ? '' : String(next));
  return next;
}

export function bindingValue(
  binding: Binding,
  reading: TagReading | undefined,
  quality: DataQuality,
  props: Record<string, unknown>,
): unknown {
  if (!reading) return undefined;
  const transformed = applyTransform(reading.value, binding.transform);
  if (!binding.expression) return transformed;
  try {
    return evaluate(parseExpression(binding.expression), {
      value: transformed,
      quality,
      props,
    });
  } catch {
    return undefined;
  }
}

export interface ResolvedBindings {
  /** Bound prop values (only targets with data). */
  props: Record<string, unknown>;
  /** Quality per bound target plus `any` (worst). */
  quality: Record<string, DataQuality>;
  visible?: boolean;
  disabled?: boolean;
  style: Record<string, string>;
  worst: DataQuality | null;
}

const QUALITY_RANK: Record<DataQuality, number> = {
  good: 0,
  uncertain: 1,
  stale: 2,
  missing: 3,
  bad: 4,
  disconnected: 5,
};

export function worseQuality(
  a: DataQuality | null,
  b: DataQuality,
): DataQuality {
  return a === null || QUALITY_RANK[b] > QUALITY_RANK[a] ? b : a;
}

/** Resolves every read binding of a node. `read(tagId)` returns the latest reading. */
export function resolveBindings(
  node: Pick<DocNode, 'bindings'>,
  read: (tagId: string) => TagReading | undefined,
  options: { now: number; connected: boolean; props?: Record<string, unknown> },
): ResolvedBindings {
  const result: ResolvedBindings = {
    props: {},
    quality: {},
    style: {},
    worst: null,
  };
  for (const [target, binding] of Object.entries(node.bindings ?? {})) {
    if (!binding || binding.mode === 'write') continue;
    const reading = read(binding.tagId);
    const quality = normalizeQuality(reading, options.now, options.connected);
    result.quality[target] = quality;
    result.worst = worseQuality(result.worst, quality);
    const value = bindingValue(binding, reading, quality, options.props ?? {});
    if (value === undefined) continue;
    if (target === 'visible') result.visible = Boolean(value);
    else if (target === 'disabled') result.disabled = Boolean(value);
    else if (target.startsWith('style.')) {
      if (typeof value === 'string' || typeof value === 'number')
        result.style[target.slice(6)] = String(value);
    } else result.props[target] = value;
  }
  if (result.worst) result.quality.any = result.worst;
  return result;
}

/** `current` as an integer for the bit modes (anything else counts as 0). */
function integerOf(current: unknown): bigint {
  return typeof current === 'number' && Number.isFinite(current)
    ? BigInt(Math.trunc(current))
    : 0n;
}

/**
 * Value written for a writeTag action (same rules as the legacy WRITE_TAG).
 * `bit-set` / `bit-clear` / `bit-toggle` set, clear or flip bit `bit` (0..31)
 * of the current integer value; undefined without a valid bit.
 */
export function writeActionValue(
  mode: WriteMode | undefined,
  configured: JsonPrimitive | undefined,
  current: unknown,
  bit?: unknown,
): number | boolean | string | undefined {
  switch (mode ?? 'set') {
    case 'toggle':
      if (typeof current === 'boolean') return !current;
      if (typeof current === 'number') return current === 0 ? 1 : 0;
      return true;
    case 'increment': {
      const step = typeof configured === 'number' ? configured : 1;
      return (typeof current === 'number' ? current : 0) + step;
    }
    case 'bit-set':
    case 'bit-clear':
    case 'bit-toggle': {
      if (
        typeof bit !== 'number' ||
        !Number.isInteger(bit) ||
        bit < 0 ||
        bit > MAX_WRITE_BIT
      )
        return undefined;
      const value = integerOf(current);
      const mask = 1n << BigInt(bit);
      if (mode === 'bit-set') return Number(value | mask);
      if (mode === 'bit-clear') return Number(value & ~mask);
      return Number(value ^ mask);
    }
    default:
      return typeof configured === 'number' ||
        typeof configured === 'boolean' ||
        typeof configured === 'string'
        ? configured
        : undefined;
  }
}
