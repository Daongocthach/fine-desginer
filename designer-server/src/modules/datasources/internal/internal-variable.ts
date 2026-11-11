/**
 * Internal variables: tags of an INTERNAL datasource. They have no address,
 * only a name and a data type; the value starts as null and is written by
 * scripts (e.g. the JSON result of an API call) or write actions. Values are
 * stored by the server in PostgreSQL (see InternalVariableStore), shared by
 * every client.
 */
export const INTERNAL_TYPE = 'INTERNAL';

/** Name and externalId of the datasource created for a project's variables. */
export const INTERNAL_DATASOURCE_NAME = 'Internal variables';
export const INTERNAL_DATASOURCE_EXTERNAL_ID = 'internal-variables';

export const VARIABLE_DATA_TYPES = [
  'NUMBER',
  'STRING',
  'BOOLEAN',
  'JSON',
] as const;
export type VariableDataType = (typeof VARIABLE_DATA_TYPES)[number];

/**
 * PROJECT variables are shared by every client (the server keeps the value).
 * SESSION variables are tags too, but their value lives only in the client
 * that runs them: the server never stores, reads or writes it.
 */
export const VARIABLE_SCOPES = ['PROJECT', 'SESSION'] as const;
export type VariableScope = (typeof VARIABLE_SCOPES)[number];

/** Scope of a variable, read from its tag config (PROJECT when unset). */
export function variableScope(config: unknown): VariableScope {
  const scope =
    config && typeof config === 'object'
      ? (config as { scope?: unknown }).scope
      : undefined;
  return scope === 'SESSION' ? 'SESSION' : 'PROJECT';
}

/** Ways the server refuses a session variable (its value is client-only). */
export const SESSION_VARIABLE_CLIENT_ONLY = 'session variable is client-only';

/** True for a session variable: an internal tag whose value lives in the client. */
export function isClientOnlyVariable(
  datasourceType: string | null | undefined,
  config: unknown,
): boolean {
  return isInternalType(datasourceType) && variableScope(config) === 'SESSION';
}

/** Largest stored value (JSON text), so one write cannot flood push clients. */
export const VARIABLE_VALUE_MAX_BYTES = 256 * 1024;

/** Variable names: a letter or _, then letters, digits, _ or . (scripts use them as keys). */
export const VARIABLE_NAME_PATTERN = /^[\p{L}_][\p{L}\p{N}_.]*$/u;
export const VARIABLE_NAME_MAX_LENGTH = 150;

export function isInternalType(type: string | null | undefined): boolean {
  return (type ?? '').trim().toUpperCase() === INTERNAL_TYPE;
}

export function isVariableDataType(value: string): value is VariableDataType {
  return (VARIABLE_DATA_TYPES as readonly string[]).includes(value);
}

/** Key of a variable's value in the tag value stores (the name may change). */
export function variableValueKey(tagId: string): string {
  return `iv|${tagId}`;
}

/** Tag ID of a key made by variableValueKey, undefined for any other key. */
export function variableTagId(key: string): string | undefined {
  return key.startsWith('iv|') ? key.slice(3) : undefined;
}

/** Case-insensitive identity of a variable name, unique per project. */
export function variableNameKey(name: string): string {
  return name.normalize('NFKC').trim().toLowerCase();
}

export class VariableValueError extends Error {}

/**
 * Checks a value against the variable's data type and returns the value to
 * store. null is accepted by every type (reset). Numbers and booleans given as
 * text are converted, so values typed in a form or read from an API work.
 */
export function coerceVariableValue(dataType: string, value: unknown): unknown {
  if (value === undefined) throw new VariableValueError('value is required');
  if (value === null) return null;
  const type = dataType.trim().toUpperCase();
  let result: unknown;
  switch (type) {
    case 'NUMBER': {
      const number =
        typeof value === 'number'
          ? value
          : typeof value === 'string' && value.trim() !== ''
            ? Number(value)
            : NaN;
      if (!Number.isFinite(number))
        throw new VariableValueError('value must be a finite number');
      result = number;
      break;
    }
    case 'BOOLEAN':
      if (typeof value === 'boolean') result = value;
      else if (value === 'true' || value === 1 || value === '1') result = true;
      else if (value === 'false' || value === 0 || value === '0')
        result = false;
      else throw new VariableValueError('value must be a boolean');
      break;
    case 'STRING':
      if (typeof value === 'string') result = value;
      else if (typeof value === 'number' || typeof value === 'boolean')
        result = String(value);
      else throw new VariableValueError('value must be a string');
      break;
    case 'JSON':
      result = value;
      break;
    default:
      throw new VariableValueError(`unsupported variable type ${dataType}`);
  }
  let size: number;
  try {
    size = Buffer.byteLength(JSON.stringify(result) ?? '', 'utf8');
  } catch {
    throw new VariableValueError('value must be JSON');
  }
  if (size > VARIABLE_VALUE_MAX_BYTES)
    throw new VariableValueError(
      `value is larger than ${VARIABLE_VALUE_MAX_BYTES / 1024} KB`,
    );
  return result;
}
