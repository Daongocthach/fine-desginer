import { BadRequestException } from '@nestjs/common';
import {
  DIRECTORY_OPERATIONS,
  type DirectoryOperation,
} from '../../runtime-store/project-directory.service';

export const HTTP_API_METHODS = ['GET', 'POST', 'PUT', 'DELETE'] as const;
export type HttpApiMethod = (typeof HTTP_API_METHODS)[number];
export const HTTP_API_BODY_TYPES = ['raw', 'form-data', 'urlencoded'] as const;
export type HttpApiBodyType = (typeof HTTP_API_BODY_TYPES)[number];
export type HttpApiFormField = { key: string; value: string; enabled: boolean };
const MAX_FORM_FIELDS = 100;
const MAX_SAVE_VARIABLES = 10;
const MAX_AUTH_TEXT = 200;

/** Copies a JSON answer value (path in `path`) into an internal variable. */
export type HttpApiSaveVariable = { path: string; variable: string };
/** `bearer` sends the token of `variable`; login/refresh are saved HTTP_API names. */
export type HttpApiAuth =
  | { type: 'none' }
  | {
      type: 'bearer';
      variable: string;
      loginFunction?: string;
      refreshFunction?: string;
    };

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

/** Rows of saveToVariables; a missing list is empty. */
function parseSaveToVariables(value: unknown): HttpApiSaveVariable[] {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > MAX_SAVE_VARIABLES)
    throw new BadRequestException('Invalid saveToVariables');
  return value.map((item: unknown) => {
    const row = item as Record<string, unknown> | null;
    const path = typeof row?.path === 'string' ? row.path.trim() : '';
    const variable =
      typeof row?.variable === 'string' ? row.variable.trim() : '';
    if (
      !row ||
      typeof row !== 'object' ||
      !path ||
      !variable ||
      path.length > MAX_AUTH_TEXT ||
      variable.length > MAX_AUTH_TEXT
    )
      throw new BadRequestException('Invalid saveToVariables');
    return { path, variable };
  });
}

/** An optional short text of the auth settings; blank means absent. */
function authText(value: unknown): string | undefined {
  if (value == null || value === '') return undefined;
  if (typeof value !== 'string' || value.length > MAX_AUTH_TEXT)
    throw new BadRequestException('Invalid auth');
  return value.trim() || undefined;
}

/** Auth settings; a missing object means no authentication. */
function parseAuth(value: unknown): HttpApiAuth {
  if (value == null) return { type: 'none' };
  if (typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException('Invalid auth');
  const row = value as Record<string, unknown>;
  const type = row.type ?? 'none';
  if (type !== 'none' && type !== 'bearer')
    throw new BadRequestException('Invalid auth');
  if (type === 'none') return { type: 'none' };
  const variable = authText(row.variable);
  if (!variable) throw new BadRequestException('Invalid auth');
  return {
    type: 'bearer',
    variable,
    loginFunction: authText(row.loginFunction),
    refreshFunction: authText(row.refreshFunction),
  };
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
  const directoryOperation = config.projectDirectoryOperation;
  if (
    directoryOperation !== undefined &&
    !(DIRECTORY_OPERATIONS as readonly unknown[]).includes(directoryOperation)
  )
    throw new BadRequestException('Invalid projectDirectoryOperation');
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
    saveToVariables: parseSaveToVariables(config.saveToVariables),
    auth: parseAuth(config.auth),
    // Fixed operation on the project's own directory tables (no HTTP request is sent).
    ...(directoryOperation !== undefined
      ? { projectDirectoryOperation: directoryOperation as DirectoryOperation }
      : {}),
  };
}

export type HttpApiConfig = ReturnType<typeof httpApiConfig>;
