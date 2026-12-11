/**
 * Current style of a TEXT value: a text template fed by the tag. Legacy `text` bindings are not
 * created any more. Plain readings show the reading (or "--"); value rules (`==` only) become a
 * value table: `{{value | map:"1":"AA" | fallback:"--"}}`, the same source the designer writes.
 * Decimal places are the `fixed:<n>` filter (`{{value | fixed:0 | fallback:"--"}}`); without it
 * the viewer shows numbers with 2 decimals.
 */
export const TEXT_VALUE_ALIAS = 'value';
/** Same limit as the designer's `fixed` filter (TEXT_TEMPLATE_FIXED_MAX). */
export const TEXT_FIXED_MAX = 10;
const MISSING_TEXT = '--';
const UNSAFE_TEXT = /[{}"\\]/;
const ALIAS_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
/** Filters that turn the reading into words: rounding it first would break their matching. */
const WORD_FILTERS = new Set(['map', 'bool']);

type Scalar = string | number | boolean;

function plain(text: unknown): string {
  return typeof text === 'string' && text.trim() && !UNSAFE_TEXT.test(text) ? text : MISSING_TEXT;
}

function quoted(text: string): string {
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Whole number of decimal places the `fixed` filter accepts. */
export function isTextDecimals(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= TEXT_FIXED_MAX;
}

/**
 * Text template for a tag: `staticText` (a plain word) is the fallback, `--` by default.
 * `decimals` adds `fixed:<n>`; it never goes with value rules (they match the raw reading).
 */
export function textValueTemplate(
  tagId: string,
  staticText?: unknown,
  rules?: unknown,
  defaultResult?: unknown,
  decimals?: unknown,
) {
  const pairs = Array.isArray(rules)
    ? rules.filter((rule): rule is { value: Scalar; result: Scalar } => rule && typeof rule === 'object' && 'value' in rule && 'result' in rule)
    : [];
  const map = pairs.length
    ? ` | map${pairs.map((rule) => `:${quoted(String(rule.value))}:${quoted(String(rule.result))}`).join('')}`
    : '';
  const fixed = !pairs.length && isTextDecimals(decimals) ? ` | fixed:${decimals}` : '';
  const fallback = pairs.length ? plain(defaultResult ?? MISSING_TEXT) : plain(staticText);
  return {
    version: 1 as const,
    source: `{{${TEXT_VALUE_ALIAS}${map}${fixed} | fallback:${quoted(fallback)}}}`,
    variables: [{ alias: TEXT_VALUE_ALIAS, tagId }],
  };
}

/** Offset after the `}}` that closes the placeholder opened at `start`; -1 when unclosed on its line. */
function placeholderEnd(source: string, start: number): number {
  let inString = false;
  for (let index = start + 2; index < source.length; index += 1) {
    const char = source[index];
    if (char === '\n') return -1;
    if (inString) {
      if (char === '\\' && (source[index + 1] === '"' || source[index + 1] === '\\')) index += 1;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '}' && source[index + 1] === '}') return index + 2;
  }
  return -1;
}

/** `|`-separated parts of a placeholder body, ignoring `|` inside quoted arguments. */
function splitFilters(body: string): string[] {
  const parts: string[] = [];
  let inString = false;
  let from = 0;
  for (let index = 0; index < body.length; index += 1) {
    const char = body[index];
    if (inString) {
      if (char === '\\' && (body[index + 1] === '"' || body[index + 1] === '\\')) index += 1;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === '|') {
      parts.push(body.slice(from, index).trim());
      from = index + 1;
    }
  }
  parts.push(body.slice(from).trim());
  return parts;
}

/** Placeholder with `fixed:<decimals>` first (`null` removes it); unchanged when it shows words. */
function withFixed(placeholder: string, decimals: number | null): string {
  const [alias, ...filters] = splitFilters(placeholder.slice(2, -2));
  if (!ALIAS_RE.test(alias) || filters.some((filter) => !filter)) return placeholder;
  const name = (filter: string) => filter.split(':')[0].trim();
  if (filters.some((filter) => WORD_FILTERS.has(name(filter)))) return placeholder;
  const others = filters.filter((filter) => name(filter) !== 'fixed');
  return `{{${[alias, ...(decimals === null ? [] : [`fixed:${decimals}`]), ...others].join(' | ')}}}`;
}

/**
 * Source with the decimal places of every number placeholder set, like the designer's
 * decimals field: `{{c_mc1_t01 | fallback:"--"}}` → `{{c_mc1_t01 | fixed:0 | fallback:"--"}}`.
 * Placeholders that map or name the value (`map`, `bool`) and `\{{` literals stay as they are.
 */
export function setTemplateDecimals(source: string, decimals: number | null): string {
  let result = '';
  let index = 0;
  while (index < source.length) {
    if (source.startsWith('\\{{', index)) {
      result += '\\{{';
      index += 3;
      continue;
    }
    if (source.startsWith('{{', index)) {
      const end = placeholderEnd(source, index);
      if (end > 0) {
        result += withFixed(source.slice(index, end), decimals);
        index = end;
        continue;
      }
    }
    result += source[index];
    index += 1;
  }
  return result;
}
