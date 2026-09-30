import type { Prisma } from '@prisma/client';

type SimulatedValue = string | number | boolean | null;

/** Value of a SIMULATOR tag at a point in time, from its `config.simulation`. */
export function simulateTagValue(
  dataType: string,
  rawConfig: Prisma.JsonValue,
  nowMs: number,
): SimulatedValue {
  const config = jsonObject(rawConfig);
  const simulation = jsonObject(config.simulation);
  const mode = String(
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
