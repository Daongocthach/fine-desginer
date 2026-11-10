import type { TextTemplateArg, TextTemplateConfig } from '../../types'
import { getParsedTextTemplate } from './text-template.parser.utils'
import { TEXT_TEMPLATE_MISSING_TEXT } from './text-template.constants'

/** One line of a value table: a tag value and the text shown for it. */
export interface ValueMapRow {
  value: string
  text: string
}

const escapeArg = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`

/**
 * Source of a value table: `{{alias | map:"1":"Chạy":"0":"Dừng" | fallback:"--"}}`.
 * Rows with an empty value are dropped; the fallback shows when no row matches.
 */
export function buildValueMapSource(alias: string, rows: readonly ValueMapRow[], fallback: string): string {
  const pairs = rows
    .filter((row) => row.value.trim() !== '')
    .map((row) => `:${escapeArg(row.value.trim())}:${escapeArg(row.text)}`)
    .join('')
  const map = pairs ? ` | map${pairs}` : ''
  return `{{${alias}${map} | fallback:${escapeArg(fallback || TEXT_TEMPLATE_MISSING_TEXT)}}}`
}

/** Free-text source of one linked value: `{{alias | fallback:"--"}}`. */
export function buildFallbackSource(alias: string, fallback: string): string {
  return buildValueMapSource(alias, [], fallback)
}

/**
 * Reads a source made by `buildValueMapSource`: one placeholder with an optional `map` filter
 * followed by a `fallback`. Anything else is not a value table (undefined).
 */
export function parseValueMapSource(
  source: string,
): { alias: string; rows: ValueMapRow[]; fallback: string } | undefined {
  const parsed = getParsedTextTemplate(source)
  if (parsed.issues.length || parsed.placeholders.length !== 1) return undefined
  // Only the placeholder: static text around it is free text, not a value table.
  if (parsed.segments.some((segment) => segment.type === 'text' && segment.value !== '')) return undefined
  const [placeholder] = parsed.placeholders
  if (!placeholder.alias) return undefined
  const names = placeholder.filters.map((filter) => filter.name)
  const fallback = placeholder.filters.find((filter) => filter.name === 'fallback')
  const map = placeholder.filters.find((filter) => filter.name === 'map')
  const allowed = names.every((name) => name === 'map' || name === 'fallback')
  if (!allowed || names.length !== (fallback ? 1 : 0) + (map ? 1 : 0) || !fallback) return undefined
  if (fallback !== placeholder.filters[placeholder.filters.length - 1]) return undefined
  return {
    alias: placeholder.alias,
    rows: map ? pairsOf(map.args) : [],
    fallback: fallback.args[0]?.value ?? TEXT_TEMPLATE_MISSING_TEXT,
  }
}

function pairsOf(args: TextTemplateArg[]): ValueMapRow[] {
  const rows: ValueMapRow[] = []
  for (let index = 0; index + 1 < args.length; index += 2)
    rows.push({ value: args[index].value, text: args[index + 1].value })
  return rows
}

/** Template of a value table: the source plus the link of its alias to the tag. */
export function valueMapTemplate(alias: string, tagId: string, rows: readonly ValueMapRow[], fallback: string): TextTemplateConfig {
  return { version: 1, source: buildValueMapSource(alias, rows, fallback), variables: [{ alias, tagId }] }
}
