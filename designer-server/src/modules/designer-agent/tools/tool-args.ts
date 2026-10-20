import { BadRequestException } from '@nestjs/common';

/** Small argument readers: a wrong argument becomes a message the model can act on. */

export type ToolArgs = Record<string, unknown>;

export function asArgs(value: unknown): ToolArgs {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as ToolArgs)
    : {};
}

function fail(message: string): never {
  throw new BadRequestException(message);
}

export function optString(
  args: ToolArgs,
  key: string,
  max = 500,
): string | undefined {
  const value = args[key];
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') fail(`"${key}" phải là chuỗi.`);
  if (value.length > max) fail(`"${key}" dài quá ${max} ký tự.`);
  return value;
}

export function reqString(args: ToolArgs, key: string, max = 500): string {
  const value = optString(args, key, max);
  if (!value?.trim()) fail(`Thiếu "${key}".`);
  return value;
}

export function optNumber(
  args: ToolArgs,
  key: string,
  range: { min?: number; max?: number } = {},
): number | undefined {
  const value = args[key];
  if (value === undefined || value === null || value === '') return undefined;
  const number = typeof value === 'string' ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isFinite(number))
    fail(`"${key}" phải là số.`);
  if (range.min !== undefined && number < range.min)
    fail(`"${key}" phải ≥ ${range.min}.`);
  if (range.max !== undefined && number > range.max)
    fail(`"${key}" phải ≤ ${range.max}.`);
  return number;
}

export function optBoolean(args: ToolArgs, key: string): boolean | undefined {
  const value = args[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'boolean') fail(`"${key}" phải là true/false.`);
  return value;
}

export function stringList(
  args: ToolArgs,
  key: string,
  max = 200,
  required = false,
): string[] {
  const value = args[key];
  if (value === undefined || value === null) {
    if (required) fail(`Thiếu "${key}".`);
    return [];
  }
  const list = typeof value === 'string' ? [value] : value;
  if (!Array.isArray(list) || list.some((item) => typeof item !== 'string'))
    fail(`"${key}" phải là mảng chuỗi.`);
  if (list.length > max) fail(`"${key}" tối đa ${max} phần tử.`);
  if (required && !list.length) fail(`"${key}" không được rỗng.`);
  return list as string[];
}

/** Page sizes and limits: a value above the cap is lowered instead of failing the call. */
export function optLimit(
  args: ToolArgs,
  key: string,
  max: number,
): number | undefined {
  const value = optNumber(args, key, { min: 1 });
  return value === undefined ? undefined : Math.min(Math.floor(value), max);
}

/**
 * List of item objects. An empty list is a no-op; a single object, or the
 * item fields given directly in args, count as a list of one.
 */
export function objectList(args: ToolArgs, key: string, max = 100): ToolArgs[] {
  let value = args[key];
  if (value === undefined || value === null) {
    const rest = { ...args };
    delete rest[key];
    if (!Object.keys(rest).length) fail(`Thiếu "${key}" (mảng đối tượng).`);
    value = [rest];
  } else if (typeof value === 'object' && !Array.isArray(value))
    value = [value];
  if (!Array.isArray(value)) fail(`"${key}" phải là mảng đối tượng.`);
  if (value.length > max) fail(`"${key}" tối đa ${max} phần tử.`);
  return value.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item))
      fail(`"${key}[${index}]" phải là đối tượng.`);
    return item as ToolArgs;
  });
}

export function optRecord(
  args: ToolArgs,
  key: string,
): Record<string, unknown> | undefined {
  const value = args[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'object' || Array.isArray(value))
    fail(`"${key}" phải là đối tượng.`);
  if (JSON.stringify(value).length > 20000) fail(`"${key}" quá lớn.`);
  return value as Record<string, unknown>;
}

export function oneOf<T extends string>(
  args: ToolArgs,
  key: string,
  values: readonly T[],
  fallback?: T,
): T {
  const value = args[key] ?? fallback;
  if (typeof value !== 'string' || !values.includes(value as T))
    fail(`"${key}" phải là một trong: ${values.join(', ')}.`);
  return value as T;
}
