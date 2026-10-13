/**
 * Alarm conditions (pure, unit tested). A numeric limit alarm is raised when
 * the value reaches the limit and cleared only when it leaves it by more than
 * the deadband (hysteresis). A delay keeps a short spike from raising it.
 */
export const ALARM_KINDS = [
  'HIHI',
  'HI',
  'LO',
  'LOLO',
  'ON',
  'OFF',
  'EQ',
  'NE',
] as const;
export type AlarmKind = (typeof ALARM_KINDS)[number];

export interface AlarmCondition {
  kind: string;
  limit: number | null;
  limitText: string | null;
  deadband: number;
  delayMs: number;
}

export interface AlarmState {
  active: boolean;
  /** Since when the condition holds while the alarm is not raised yet (delay). */
  pendingSince?: number;
}

function numberOf(value: unknown): number | undefined {
  if (typeof value === 'number')
    return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function truthy(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  const numeric = numberOf(value);
  if (numeric !== undefined) return numeric !== 0;
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase();
    if (['true', 'on', 'running', 'open', 'fault', 'alarm'].includes(text))
      return true;
    if (['false', 'off', 'stopped', 'closed', 'normal', ''].includes(text))
      return false;
  }
  return undefined;
}

/**
 * Whether the alarm should be active for `value`, given whether it is active
 * now (for the hysteresis). Undefined when the value cannot be judged (no
 * value, wrong type): the state is kept.
 */
export function conditionHolds(
  condition: AlarmCondition,
  value: unknown,
  active: boolean,
): boolean | undefined {
  const kind = condition.kind.toUpperCase();
  const deadband = Math.max(0, condition.deadband || 0);
  if (kind === 'HIHI' || kind === 'HI' || kind === 'LO' || kind === 'LOLO') {
    const numeric = numberOf(value);
    if (
      numeric === undefined ||
      condition.limit === null ||
      !Number.isFinite(condition.limit)
    )
      return undefined;
    const high = kind === 'HIHI' || kind === 'HI';
    if (high)
      return active
        ? numeric > condition.limit - deadband
        : numeric >= condition.limit;
    return active
      ? numeric < condition.limit + deadband
      : numeric <= condition.limit;
  }
  if (kind === 'ON' || kind === 'OFF') {
    const state = truthy(value);
    if (state === undefined) return undefined;
    return kind === 'ON' ? state : !state;
  }
  if (kind === 'EQ' || kind === 'NE') {
    if (value === null || value === undefined) return undefined;
    const expected =
      condition.limitText ??
      (condition.limit === null ? null : String(condition.limit));
    if (expected === null) return undefined;
    const numeric = numberOf(value);
    const equal =
      numeric !== undefined &&
      condition.limit !== null &&
      condition.limitText === null
        ? numeric === condition.limit
        : String(value).trim() === expected.trim();
    return kind === 'EQ' ? equal : !equal;
  }
  return undefined;
}

/**
 * Next step of an alarm for a new reading: `raise`, `clear` or nothing, and
 * the state to keep. Bad quality readings change nothing.
 */
export function evaluateAlarm(
  condition: AlarmCondition,
  state: AlarmState,
  reading: { value: unknown; quality?: string } | undefined,
  now: number,
): { action: 'raise' | 'clear' | null; state: AlarmState } {
  const quality = (reading?.quality ?? '').toUpperCase();
  if (
    !reading ||
    (quality && !quality.startsWith('GOOD') && !quality.startsWith('UNCERTAIN'))
  )
    return { action: null, state };
  const holds = conditionHolds(condition, reading.value, state.active);
  if (holds === undefined) return { action: null, state };
  if (state.active)
    return holds
      ? { action: null, state }
      : { action: 'clear', state: { active: false } };
  if (!holds) return { action: null, state: { active: false } };
  const since = state.pendingSince ?? now;
  if (now - since >= Math.max(0, condition.delayMs || 0))
    return { action: 'raise', state: { active: true } };
  return { action: null, state: { active: false, pendingSince: since } };
}

/** Whether a new historian sample should be stored. */
export function shouldStoreSample(
  last: { value: unknown; quality: string; at: number } | undefined,
  reading: { value: unknown; quality: string },
  deadband: number,
  now: number,
  options: { minIntervalMs: number; heartbeatMs: number },
): boolean {
  if (!last) return true;
  const elapsed = now - last.at;
  if (elapsed >= options.heartbeatMs) return true;
  if (elapsed < options.minIntervalMs) return false;
  if (last.quality !== reading.quality) return true;
  const before = numberOf(last.value);
  const after = numberOf(reading.value);
  if (
    before !== undefined &&
    after !== undefined &&
    typeof reading.value !== 'string'
  )
    return (
      Math.abs(after - before) > Math.max(0, deadband) ||
      (deadband <= 0 && after !== before)
    );
  return JSON.stringify(last.value) !== JSON.stringify(reading.value);
}

/** Numeric and text parts of a sample value. */
export function sampleParts(value: unknown): {
  valueNum: number | null;
  valueText: string | null;
} {
  const numeric = typeof value === 'string' ? undefined : numberOf(value);
  if (numeric !== undefined) return { valueNum: numeric, valueText: null };
  if (value === null || value === undefined)
    return { valueNum: null, valueText: null };
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return { valueNum: null, valueText: text.slice(0, 500) };
}

/** At most `maxPoints` points: min and max of each time bucket (keeps peaks). */
export function downsample<
  T extends { ts: number; value: number | string | null },
>(points: T[], maxPoints: number): T[] {
  if (points.length <= maxPoints || maxPoints < 4) return points;
  const buckets = Math.floor(maxPoints / 2);
  const first = points[0].ts;
  const span = Math.max(1, points[points.length - 1].ts - first + 1);
  const result: T[] = [];
  let bucket = -1;
  let low: T | undefined;
  let high: T | undefined;
  const flush = () => {
    if (!low || !high) return;
    if (low === high) result.push(low);
    else result.push(...(low.ts <= high.ts ? [low, high] : [high, low]));
  };
  for (const point of points) {
    const index = Math.min(
      buckets - 1,
      Math.floor(((point.ts - first) / span) * buckets),
    );
    if (index !== bucket) {
      flush();
      bucket = index;
      low = high = point;
      continue;
    }
    if (typeof point.value !== 'number') continue;
    if (typeof low!.value !== 'number' || point.value < low!.value) low = point;
    if (typeof high!.value !== 'number' || point.value > high!.value)
      high = point;
  }
  flush();
  return result;
}
