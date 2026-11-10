/**
 * Current style of a TEXT value: a text template fed by the tag. Legacy `text` bindings are not
 * created any more. Plain readings show the reading (or "--"); value rules (`==` only) become a
 * value table: `{{value | map:"1":"AA" | fallback:"--"}}`, the same source the designer writes.
 */
export const TEXT_VALUE_ALIAS = 'value';
const MISSING_TEXT = '--';
const UNSAFE_TEXT = /[{}"\\]/;

type Scalar = string | number | boolean;

function plain(text: unknown): string {
  return typeof text === 'string' && text.trim() && !UNSAFE_TEXT.test(text) ? text : MISSING_TEXT;
}

function quoted(text: string): string {
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Text template for a tag: `staticText` (a plain word) is the fallback, `--` by default. */
export function textValueTemplate(tagId: string, staticText?: unknown, rules?: unknown, defaultResult?: unknown) {
  const pairs = Array.isArray(rules)
    ? rules.filter((rule): rule is { value: Scalar; result: Scalar } => rule && typeof rule === 'object' && 'value' in rule && 'result' in rule)
    : [];
  const map = pairs.length
    ? ` | map${pairs.map((rule) => `:${quoted(String(rule.value))}:${quoted(String(rule.result))}`).join('')}`
    : '';
  const fallback = pairs.length ? plain(defaultResult ?? MISSING_TEXT) : plain(staticText);
  return {
    version: 1 as const,
    source: `{{${TEXT_VALUE_ALIAS}${map} | fallback:${quoted(fallback)}}}`,
    variables: [{ alias: TEXT_VALUE_ALIAS, tagId }],
  };
}
