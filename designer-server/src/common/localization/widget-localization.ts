import { BadRequestException } from '@nestjs/common';

export const TRANSLATABLE_CONFIG_KEYS = new Set([
  'text',
  'label',
  'title',
  'placeholder',
  'description',
  'tooltip',
  'unit',
]);

/** Config paths translated although their key is not in `TRANSLATABLE_CONFIG_KEYS` (TEXT widget templates). */
export const TRANSLATABLE_CONFIG_PATHS = new Set(['textTemplate.source']);

/** Glossary term key, referenced in widget texts as `{t.key}`. */
export const GLOSSARY_KEY_PATTERN = /^[A-Za-z_][\w.-]{0,99}$/;
export const GLOSSARY_TEXT_MAX_LENGTH = 500;
export const GLOSSARY_MAX_TERMS = 2000;

export interface TranslatableValue {
  property: string;
  value: string;
}

export function extractTranslatableValues(
  value: unknown,
  path: string[] = [],
): TranslatableValue[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      extractTranslatableValues(item, [...path, String(index)]),
    );
  }
  if (!isRecord(value)) return [];

  const result: TranslatableValue[] = [];
  for (const [key, child] of Object.entries(value)) {
    const childPath = [...path, key];
    if (
      typeof child === 'string' &&
      (TRANSLATABLE_CONFIG_KEYS.has(key) ||
        TRANSLATABLE_CONFIG_PATHS.has(childPath.join('.')))
    ) {
      result.push({ property: childPath.join('.'), value: child });
    } else if (child !== null && typeof child === 'object') {
      result.push(...extractTranslatableValues(child, childPath));
    }
  }
  return result;
}

export function getStringAtPath(
  value: unknown,
  property: string,
): string | undefined {
  let current: unknown = value;
  for (const segment of property.split('.')) {
    if (Array.isArray(current)) {
      if (!/^\d+$/.test(segment)) return undefined;
      current = current[Number(segment)];
    } else if (isRecord(current)) {
      current = current[segment];
    } else {
      return undefined;
    }
  }
  return typeof current === 'string' ? current : undefined;
}

export function setValueAtPath(
  value: Record<string, unknown>,
  property: string,
  nextValue: string,
): void {
  const segments = property.split('.');
  let current: unknown = value;
  for (let index = 0; index < segments.length - 1; index += 1) {
    const segment = segments[index];
    if (Array.isArray(current)) {
      current = current[Number(segment)];
    } else if (isRecord(current)) {
      current = current[segment];
    } else {
      return;
    }
  }
  const last = segments.at(-1);
  if (!last) return;
  if (Array.isArray(current)) current[Number(last)] = nextValue;
  else if (isRecord(current)) current[last] = nextValue;
}

export function placeholders(value: string): string[] {
  return (
    value.match(
      /\{\{[^{}]+\}\}|\$\{[^{}]+\}|\{[A-Za-z_][\w.-]*\}|%(?:\d+\$)?[a-zA-Z]|:[A-Za-z_]\w*/g,
    ) ?? []
  ).sort();
}

export function hasSamePlaceholders(source: string, translated: string) {
  const left = placeholders(source);
  const right = placeholders(translated);
  return (
    left.length === right.length && left.every((item, i) => item === right[i])
  );
}

export function isTranslatableProperty(property: string) {
  const leaf = property.split('.').at(-1) ?? '';
  return (
    TRANSLATABLE_CONFIG_KEYS.has(leaf) ||
    TRANSLATABLE_CONFIG_PATHS.has(property)
  );
}

export function normalizeLocale(locale: string) {
  try {
    return Intl.getCanonicalLocales(locale.trim())[0];
  } catch {
    throw new BadRequestException(`Invalid locale: ${locale}`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
