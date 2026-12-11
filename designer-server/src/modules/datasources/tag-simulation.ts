import type { Prisma } from '@prisma/client';
import type { TagValueConsumer } from './dto/read-tag-values.dto';

type SimulatedValue = string | number | boolean | null;

/**
 * Whether SIMULATOR tags rest at their initial value: on the runtime of a
 * project that does not run its simulation there (`Project.runtimeSimulation`).
 * The designer (editor, preview) always simulates.
 */
export function simulationFrozen(
  consumer: TagValueConsumer,
  runtimeSimulation: boolean,
): boolean {
  return consumer === 'runtime' && !runtimeSimulation;
}

/**
 * Value of a SIMULATOR tag at a point in time, from its `config.simulation`.
 * `frozen`: its initial value (the configured value, else the minimum / false),
 * whatever the mode.
 */
export function simulateTagValue(
  dataType: string,
  rawConfig: Prisma.JsonValue,
  nowMs: number,
  frozen = false,
): SimulatedValue {
  const config = jsonObject(rawConfig);
  const simulation = jsonObject(config.simulation);
  const mode = frozen
    ? 'constant'
    : String(
        simulation.mode ?? config.simulationMode ?? 'constant',
      ).toLowerCase();
  const normalizedType = dataType.trim().toUpperCase();
  const min = numberValue(simulation.min ?? config.min);
  const max = numberValue(simulation.max ?? config.max);
  const configuredValue =
    simulation.value ??
    config.value ??
    simulation.initialValue ??
    config.initialValue ??
    config.defaultValue;
  const numericMin = min ?? 0;
  const numericMax = max ?? (normalizedType.includes('BOOL') ? 1 : 100);
  const periodMs = Math.max(
    100,
    numberValue(simulation.periodMs ?? config.periodMs) ?? 5000,
  );
  let value: unknown = configuredValue;

  if (mode === 'sine') {
    const phase = numberValue(simulation.phase) ?? 0;
    const ratio = (Math.sin((nowMs / periodMs) * Math.PI * 2 + phase) + 1) / 2;
    value = numericMin + ratio * (numericMax - numericMin);
  } else if (mode === 'sawtooth') {
    const ratio = (nowMs % periodMs) / periodMs;
    value = numericMin + ratio * (numericMax - numericMin);
  } else if (mode === 'toggle') {
    value = Math.floor(nowMs / periodMs) % 2 === 0;
  } else if (mode === 'keyframes') {
    const offsetMs = numberValue(simulation.offsetMs) ?? 0;
    value = keyframeValue(simulation.points, nowMs + offsetMs, periodMs);
  }

  if (value === undefined) {
    if (normalizedType.includes('BOOL')) value = false;
    else if (isNumericType(normalizedType)) value = numericMin;
    else if (
      normalizedType.includes('STRING') ||
      normalizedType.includes('TEXT')
    ) {
      value = '';
    } else {
      value = null;
    }
  }
  return coerceValue(value, normalizedType);
}

function isNumericType(dataType: string): boolean {
  return ['INT', 'FLOAT', 'DOUBLE', 'NUMBER', 'REAL'].some((type) =>
    dataType.includes(type),
  );
}

function coerceValue(value: unknown, dataType: string): SimulatedValue {
  if (dataType.includes('BOOL')) {
    if (typeof value === 'string')
      return ['true', '1', 'on', 'yes'].includes(value.toLowerCase());
    return Boolean(value);
  }
  if (isNumericType(dataType)) {
    const numeric = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(numeric)) return 0;
    return dataType.includes('INT') ? Math.round(numeric) : numeric;
  }
  if (value === null || value === undefined) return null;
  if (dataType.includes('STRING') || dataType.includes('TEXT')) {
    return String(value);
  }
  return typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
    ? value
    : null;
}

/**
 * `keyframes` mode: `points` are `[timeMs, value]` pairs within one period,
 * repeated every `periodMs`; values in between are linear, and the last point
 * runs back to the first across the period boundary (a recorded motion cycle).
 */
function keyframeValue(
  rawPoints: unknown,
  timeMs: number,
  periodMs: number,
): number | undefined {
  if (!Array.isArray(rawPoints)) return undefined;
  const points = rawPoints
    .map((point) =>
      Array.isArray(point)
        ? [numberValue(point[0]), numberValue(point[1])]
        : [undefined, undefined],
    )
    .filter(
      (point): point is [number, number] =>
        point[0] !== undefined && point[1] !== undefined,
    )
    .map(([at, value]): [number, number] => [
      ((at % periodMs) + periodMs) % periodMs,
      value,
    ])
    .sort((a, b) => a[0] - b[0]);
  if (!points.length) return undefined;
  const t = ((timeMs % periodMs) + periodMs) % periodMs;
  const nextIndex = points.findIndex(([at]) => at > t);
  const [fromAt, from] =
    nextIndex <= 0 ? points[points.length - 1] : points[nextIndex - 1];
  const [toAt, to] = nextIndex < 0 ? points[0] : points[nextIndex];
  const span = (toAt - fromAt + periodMs) % periodMs || periodMs;
  const ratio = ((t - fromAt + periodMs) % periodMs) / span;
  return from + (to - from) * ratio;
}

function numberValue(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const numeric = Number(value);
    if (Number.isFinite(numeric)) return numeric;
  }
  return undefined;
}

function jsonObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
