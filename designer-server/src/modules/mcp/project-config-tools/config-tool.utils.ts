import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance, type ClassConstructor } from 'class-transformer';
import { validate, type ValidationError } from 'class-validator';
import type { PrismaService } from '../../../database/prisma.service';

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PROJECT_ID_SCHEMA = {
  type: 'string',
  format: 'uuid',
  description: 'UUID của dự án (từ list_projects).',
} as const;

const MASK = '***';

const SENSITIVE_KEYS = new Set([
  'authorization',
  'credential',
  'credentials',
  'password',
  'passwd',
  'passphrase',
  'secret',
  'token',
  'apikey',
  'xapikey',
  'privatekey',
  'accesstoken',
  'refreshtoken',
  'clientsecret',
  'encryptedpassword',
  'bearer',
]);

const SENSITIVE_SUFFIXES = [
  'password',
  'passwd',
  'passphrase',
  'secret',
  'token',
  'apikey',
  'privatekey',
  'credential',
  'credentials',
];

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value.trim());
}

export function requireUuid(
  args: Record<string, unknown>,
  key: string,
): string {
  const value = args[key];
  if (!isUuid(value)) {
    throw new BadRequestException(`"${key}" phải là UUID hợp lệ.`);
  }
  return value.trim();
}

export function requireNonEmptyString(
  args: Record<string, unknown>,
  key: string,
  maxLength = 500,
): string {
  const value = args[key];
  if (typeof value !== 'string' || !value.trim()) {
    throw new BadRequestException(`"${key}" phải là chuỗi không rỗng.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new BadRequestException(`"${key}" tối đa ${maxLength} ký tự.`);
  }
  return trimmed;
}

export function assertKnownKeys(
  obj: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  label = 'tham số',
): void {
  const unknown = Object.keys(obj).filter((key) => !allowed.has(key));
  if (unknown.length > 0) {
    throw new BadRequestException(
      `${label} chứa trường không được phép: ${unknown.join(', ')}.`,
    );
  }
}

export function omitKeys(
  args: Record<string, unknown>,
  keys: readonly string[],
): Record<string, unknown> {
  const skip = new Set(keys);
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    if (!skip.has(key) && value !== undefined) out[key] = value;
  }
  return out;
}

/**
 * Validates plain MCP arguments against the exact REST DTO class using
 * `whitelist` and `forbidNonWhitelisted` so MCP cannot bypass REST rules.
 */
export async function validateDto<T extends object>(
  cls: ClassConstructor<T>,
  input: unknown,
): Promise<T> {
  if (!isPlainObject(input)) {
    throw new BadRequestException('Dữ liệu đầu vào phải là một đối tượng.');
  }
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) cleaned[key] = value;
  }
  const dto = plainToInstance(cls, cleaned);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  if (errors.length > 0) {
    throw new BadRequestException(formatValidationErrors(errors).join('; '));
  }
  return dto;
}

function formatValidationErrors(
  errors: ValidationError[],
  prefix = '',
): string[] {
  const messages: string[] = [];
  for (const err of errors) {
    const path = prefix ? `${prefix}.${err.property}` : err.property;
    if (err.constraints) {
      for (const msg of Object.values(err.constraints)) {
        messages.push(`${path}: ${msg}`);
      }
    }
    if (err.children?.length) {
      messages.push(...formatValidationErrors(err.children, path));
    }
  }
  return messages.length ? messages : ['Dữ liệu không hợp lệ.'];
}

function normalizeSecretKey(key: string): string {
  return key.replace(/[_\s-]/g, '').toLowerCase();
}

export function isSensitiveKey(key: string): boolean {
  const normalized = normalizeSecretKey(key);
  return (
    SENSITIVE_KEYS.has(normalized) ||
    SENSITIVE_SUFFIXES.some((suffix) => normalized.endsWith(suffix))
  );
}

/**
 * Recursively replaces secret/credential values with `'***'` so MCP tool
 * responses never expose passwords, tokens, API keys or authorization headers.
 */
export function maskSecrets<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) return value;
  if (Array.isArray(value)) {
    return value.map((item) => maskSecrets(item)) as unknown as T;
  }
  const obj = value as Record<string, unknown>;
  const isKeyValuePair =
    typeof obj.key === 'string' && 'value' in obj && isSensitiveKey(obj.key);

  const masked: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(obj)) {
    if (isKeyValuePair && key === 'value') {
      masked[key] = hasNonEmptySecret(item) ? MASK : item;
      continue;
    }
    if (isSensitiveKey(key)) {
      masked[key] = maskSecretValue(item);
      continue;
    }
    masked[key] = maskSecrets(item);
  }
  return masked as T;
}

function hasNonEmptySecret(value: unknown): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.length > 0;
  return true;
}

function maskSecretValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return value.length > 0 ? MASK : value;
  if (Array.isArray(value)) return value.length > 0 ? MASK : value;
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        hasNonEmptySecret(v) ? MASK : v,
      ]),
    );
  }
  return MASK;
}

/** Resolves a tag in `projectId` by UUID or case-insensitive name. */
export async function resolveProjectTag(
  prisma: PrismaService,
  projectId: string,
  ref: string,
): Promise<{ id: string; name: string }> {
  const trimmed = ref.trim();
  if (!trimmed) {
    throw new BadRequestException(
      '"tag" phải là UUID hoặc tên tag không rỗng.',
    );
  }
  if (isUuid(trimmed)) {
    const tag = await prisma.tag.findFirst({
      where: { id: trimmed, projectId },
      select: { id: true, name: true },
    });
    if (!tag) throw new NotFoundException(`Không tìm thấy tag "${trimmed}".`);
    return tag;
  }
  const matches = await prisma.tag.findMany({
    where: { projectId, name: { equals: trimmed, mode: 'insensitive' } },
    select: { id: true, name: true, datasourceId: true },
    take: 5,
  });
  if (matches.length === 0) {
    throw new NotFoundException(`Không tìm thấy tag "${trimmed}" trong dự án.`);
  }
  if (matches.length === 1) {
    return { id: matches[0].id, name: matches[0].name };
  }
  const exact = matches.filter((item) => item.name === trimmed);
  if (exact.length === 1) {
    return { id: exact[0].id, name: exact[0].name };
  }
  const ids = matches.map((item) => item.id).join(', ');
  throw new BadRequestException(
    `Có nhiều tag trùng tên "${trimmed}" trong dự án. Hãy truyền UUID cụ thể: ${ids}.`,
  );
}

/** Resolves a screen in `projectId` by UUID or case-insensitive name. */
export async function resolveProjectScreen(
  prisma: PrismaService,
  projectId: string,
  ref: string,
): Promise<{ id: string; name: string; type: string }> {
  const trimmed = ref.trim();
  if (!trimmed) {
    throw new BadRequestException(
      '"screen" phải là UUID hoặc tên màn hình không rỗng.',
    );
  }
  if (isUuid(trimmed)) {
    const screen = await prisma.screen.findFirst({
      where: { id: trimmed, projectId },
      select: { id: true, name: true, type: true },
    });
    if (!screen) {
      throw new NotFoundException(`Không tìm thấy màn hình "${trimmed}".`);
    }
    return screen;
  }
  const matches = await prisma.screen.findMany({
    where: { projectId, name: { equals: trimmed, mode: 'insensitive' } },
    select: { id: true, name: true, type: true },
    take: 5,
  });
  if (matches.length === 0) {
    throw new NotFoundException(
      `Không tìm thấy màn hình "${trimmed}" trong dự án.`,
    );
  }
  if (matches.length === 1) return matches[0];
  const exact = matches.filter((item) => item.name === trimmed);
  if (exact.length === 1) return exact[0];
  const ids = matches.map((item) => item.id).join(', ');
  throw new BadRequestException(
    `Có nhiều màn hình trùng tên "${trimmed}". Hãy truyền UUID cụ thể: ${ids}.`,
  );
}
