import { isUuid } from '../../hmi-core';
import { packageError, type ReadPackage } from './package-zip';

/** Field validators of `project/` files: a bad value fails the import with PACKAGE_INVALID_DATA. */
export type Json = Record<string, unknown>;

export const isObject = (value: unknown): value is Json =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function fail(file: string, message: string): never {
  throw packageError(`${file}: ${message}`, 'PACKAGE_INVALID_DATA');
}

export function str(
  file: string,
  value: unknown,
  field: string,
  max: number,
  optional = false,
): string {
  if ((value === null || value === undefined) && optional) return '';
  if (typeof value !== 'string' || value.length > max)
    fail(file, `${field} must be a string of at most ${max} characters`);
  return value;
}

export function nullableStr(
  file: string,
  value: unknown,
  field: string,
  max: number,
): string | null {
  if (value === null || value === undefined) return null;
  return str(file, value, field, max);
}

export function uuid(file: string, value: unknown, field: string): string {
  if (!isUuid(value)) fail(file, `${field} must be a UUID`);
  return value.toLowerCase();
}

export function int(
  file: string,
  value: unknown,
  field: string,
  min: number,
  max: number,
): number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < min ||
    value > max
  )
    fail(file, `${field} must be an integer between ${min} and ${max}`);
  return value;
}

export function bool(value: unknown) {
  return value === true;
}

export function array(file: string, value: unknown, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max)
    fail(file, `must be a list of at most ${max} items`);
  return value;
}

export function unique<T>(
  file: string,
  items: T[],
  key: (item: T) => string,
  what: string,
) {
  const seen = new Set<string>();
  for (const item of items) {
    const value = key(item);
    if (seen.has(value)) fail(file, `duplicate ${what} ${value.slice(0, 80)}`);
    seen.add(value);
  }
}

export function readJson(pkg: ReadPackage, file: string): unknown {
  const buffer = pkg.json.get(file);
  if (!buffer) fail(file, 'is missing');
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch {
    fail(file, 'is not valid JSON');
  }
}
