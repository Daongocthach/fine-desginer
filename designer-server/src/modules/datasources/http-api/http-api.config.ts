import { BadRequestException } from '@nestjs/common';

export const HTTP_API_METHODS = ['GET', 'POST', 'PUT', 'DELETE'] as const;
export type HttpApiMethod = (typeof HTTP_API_METHODS)[number];
export const HTTP_API_BODY_TYPES = ['raw', 'form-data', 'urlencoded'] as const;
export type HttpApiBodyType = (typeof HTTP_API_BODY_TYPES)[number];
export type HttpApiFormField = { key: string; value: string; enabled: boolean };
const MAX_FORM_FIELDS = 100;

/** A `{{name}}` placeholder; the URL check treats it as a short token. */
const PLACEHOLDER = /\{\{\s*[A-Za-z_][A-Za-z0-9_]*\s*\}\}/g;

/** Rows of a form body; a missing list is empty. */
function parseFormFields(value: unknown): HttpApiFormField[] {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > MAX_FORM_FIELDS)
    throw new BadRequestException('Invalid formFields');
  return value.map((item: unknown) => {
    const row = item as Record<string, unknown> | null;
    if (
      !row ||
      typeof row !== 'object' ||
      typeof row.key !== 'string' ||
      typeof row.value !== 'string' ||
      typeof row.enabled !== 'boolean'
    )
      throw new BadRequestException('Invalid formFields');
    return { key: row.key, value: row.value, enabled: row.enabled };
  });
}

export function httpApiConfig(config: Record<string, unknown>) {
  try {
    if (
      typeof config.url !== 'string' ||
      !['http:', 'https:'].includes(
        new URL(config.url.replace(PLACEHOLDER, '0')).protocol,
      )
    )
      throw new Error();
  } catch {
    throw new BadRequestException('Invalid URL');
  }
  const method = config.method ?? 'GET';
  if (!HTTP_API_METHODS.includes(method as HttpApiMethod))
    throw new BadRequestException('Invalid method');
  const headers = config.headers ?? {};
  if (
    typeof headers !== 'object' ||
    Array.isArray(headers) ||
    Object.keys(headers).length > 20
  )
    throw new BadRequestException('Invalid headers');
  for (const [key, value] of Object.entries(headers)) {
    if (
      !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key) ||
      typeof value !== 'string' ||
      /[\r\n\0]/.test(value)
    )
      throw new BadRequestException('Invalid headers');
  }
  const bodyType = config.bodyType ?? 'raw';
  if (!HTTP_API_BODY_TYPES.includes(bodyType as HttpApiBodyType))
    throw new BadRequestException('Invalid bodyType');
  if (config.body != null && typeof config.body !== 'string')
    throw new BadRequestException('Invalid body');
  const formFields = parseFormFields(config.formFields);
  if (config.rowsPath != null && typeof config.rowsPath !== 'string')
    throw new BadRequestException('Invalid rowsPath');
  if (
    config.keyColumn != null &&
    (typeof config.keyColumn !== 'string' || !config.keyColumn.trim())
  )
    throw new BadRequestException('Invalid keyColumn');
  if (
    config.description != null &&
    (typeof config.description !== 'string' || config.description.length > 500)
  )
    throw new BadRequestException('Invalid description');
  return {
    url: config.url as string,
    method: method as HttpApiMethod,
    headers: headers as Record<string, string>,
    bodyType: bodyType as HttpApiBodyType,
    body:
      method === 'GET'
        ? null
        : ((config.body as string | null | undefined) ?? null),
    formFields: method === 'GET' ? [] : formFields,
    rowsPath: (config.rowsPath as string | undefined) ?? '',
    keyColumn: (config.keyColumn as string | undefined) ?? null,
    pollIntervalMs:
      typeof config.pollIntervalMs === 'number' &&
      Number.isFinite(config.pollIntervalMs)
        ? Math.max(1000, Math.min(60000, config.pollIntervalMs))
        : 5000,
    description: (config.description as string | undefined) ?? '',
  };
}

export type HttpApiConfig = ReturnType<typeof httpApiConfig>;
