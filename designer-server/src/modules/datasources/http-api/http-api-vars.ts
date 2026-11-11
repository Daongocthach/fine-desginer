import { BadRequestException } from '@nestjs/common';
import {
  registerDecorator,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator';
import type { HttpApiFormField } from './http-api.config';

export type HttpApiVarValue = string | number | boolean | null;
export type HttpApiVars = Record<string, HttpApiVarValue>;

const MAX_VARS = 50;
const MAX_VALUE_LENGTH = 2000;
const VAR_PATTERN = /\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g;

/** Why `vars` is not acceptable, or null when it is. */
export function checkHttpApiVars(vars: unknown): string | null {
  if (!vars || typeof vars !== 'object' || Array.isArray(vars))
    return 'Invalid vars';
  const entries = Object.entries(vars);
  if (entries.length > MAX_VARS) return 'Too many variables';
  for (const [, value] of entries) {
    if (typeof value === 'string') {
      if (value.length > MAX_VALUE_LENGTH) return 'Variable value is too long';
    } else if (
      value !== null &&
      typeof value !== 'number' &&
      typeof value !== 'boolean'
    )
      return 'Invalid variable value';
  }
  return null;
}

/** Class-validator rule for a `vars` property. */
export function IsHttpApiVars(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isHttpApiVars',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) => checkHttpApiVars(value) === null,
        defaultMessage: (args: ValidationArguments) =>
          checkHttpApiVars(args.value) ?? 'Invalid vars',
      },
    });
}

/** Only enabled rows with a key are sent, so only they need values. */
function isActiveField(field: { key: string; enabled?: boolean }): boolean {
  return field.enabled !== false && field.key.trim() !== '';
}

function activeFormFields<T extends { key: string; enabled?: boolean }>(
  fields: T[] | undefined,
): T[] {
  return (fields ?? []).filter(isActiveField);
}

/** Names of the `{{name}}` placeholders of a config, in order of appearance. */
export function httpApiVarNames(config: {
  url: string;
  headers: Record<string, string>;
  body?: string | null;
  formFields?: Pick<HttpApiFormField, 'key' | 'value' | 'enabled'>[];
}): string[] {
  const names = new Set<string>();
  const texts = [
    config.url,
    ...Object.values(config.headers),
    config.body ?? '',
    ...activeFormFields(config.formFields).flatMap((field) => [
      field.key,
      field.value,
    ]),
  ];
  for (const text of texts)
    for (const match of text.matchAll(VAR_PATTERN)) names.add(match[1]);
  return [...names];
}

/**
 * Replaces every placeholder in url, header values and body. URL values are
 * percent-encoded; header values must not break the header line; body values
 * are inserted raw. A placeholder without a value is refused.
 */
export function applyHttpApiVars<
  T extends {
    url: string;
    headers: Record<string, string>;
    body: string | null;
    formFields?: HttpApiFormField[];
  },
>(config: T, vars: HttpApiVars = {}): T {
  const invalid = checkHttpApiVars(vars);
  if (invalid) throw new BadRequestException(invalid);
  const replace = (text: string, encode: boolean) =>
    text.replace(VAR_PATTERN, (_, name: string) => {
      if (!Object.prototype.hasOwnProperty.call(vars, name))
        throw new BadRequestException(`missing variable "${name}"`);
      const value = String(vars[name]);
      return encode ? encodeURIComponent(value) : value;
    });
  // Same order as httpApiVarNames: url, headers, body, form fields.
  const url = replace(config.url, true);
  const headers: Record<string, string> = {};
  for (const [key, value] of Object.entries(config.headers)) {
    const replaced = replace(value, false);
    if (/[\r\n\0]/.test(replaced))
      throw new BadRequestException('Invalid headers');
    headers[key] = replaced;
  }
  return {
    ...config,
    url,
    headers,
    body: config.body == null ? null : replace(config.body, false),
    formFields: config.formFields?.map((field) =>
      isActiveField(field)
        ? {
            ...field,
            key: replace(field.key, false),
            value: replace(field.value, false),
          }
        : field,
    ),
  };
}
