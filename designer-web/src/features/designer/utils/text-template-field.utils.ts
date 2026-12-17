import type { DesignerWidget, TextTemplateConfig, WidgetBinding, WidgetConfig } from '@/features/widgets/types'
import {
  aliasForTag,
  createTextTemplate,
  escapeTemplateText,
  getParsedTextTemplate,
  getTextTemplate,
  TEXT_TEMPLATE_FIXED_MAX,
  TEXT_TEMPLATE_MAX_SOURCE_LENGTH,
  unescapeTemplateText,
} from '@/features/widgets/utils/text-template'
import { matchesSearch } from '@/features/settings/utils/search.utils'
import type { TextTemplateSampleId } from '../constants/text-template.constants'
import { TAG_PICKER_MAX_RESULTS, type TagOption } from './tag-picker.utils'

/** Tags whose name or address contains every word of `query` (no case, no Vietnamese diacritics). */
export function searchTemplateTags<T extends TagOption>(
  tags: readonly T[],
  query: string,
  limit = TAG_PICKER_MAX_RESULTS,
): { items: T[]; total: number } {
  const items: T[] = []
  let total = 0
  for (const tag of tags) {
    if (!matchesSearch(query, tag.name, tag.address ?? '')) continue
    total += 1
    if (items.length < limit) items.push(tag)
  }
  return { items, total }
}

/** A string argument of a template filter: `"..."` with `\` and `"` escaped. */
export function quoteTemplateString(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

export function textTemplateSampleAlias(id: TextTemplateSampleId): string {
  return id === 'bool' ? 'running' : id === 'duration' ? 'runtime' : 'temp'
}

/** Syntax of a help sample; `words` are the translated state texts of the bool sample. */
export function textTemplateSampleSyntax(id: TextTemplateSampleId, words: { on: string; off: string }): string {
  switch (id) {
    case 'value':
      return '{{temp}}'
    case 'fixed':
      return '{{temp | fixed:1}}'
    case 'bool':
      return `{{running | bool:${quoteTemplateString(words.on)}:${quoteTemplateString(words.off)}}}`
    case 'duration':
      return '{{runtime | duration}}'
    case 'fallback':
      return '{{temp | fallback:"--"}}'
    case 'combined':
      return '{{temp | fixed:1 | fallback:"--"}}'
  }
}

/** The read binding that feeds the text of a TEXT widget the old way. */
export function legacyTextBinding(widget: Pick<DesignerWidget, 'bindings'>): WidgetBinding | undefined {
  return (widget.bindings ?? []).find(
    (binding) => binding.property === 'text' && Boolean(binding.tagId) && binding.bindingType !== 'WRITE',
  )
}

/**
 * Source shown by the editor: the template, or the static text made literal
 * (`{{` escaped) so old text never turns into placeholders.
 */
export function editorSourceOf(widget: Pick<DesignerWidget, 'type' | 'config'>): string {
  const template = getTextTemplate(widget)
  if (template) return template.source
  return typeof widget.config.text === 'string' ? escapeTemplateText(widget.config.text) : ''
}

/** Result of replacing `from..to` with `text`; the caret goes after the inserted text. */
export function replaceSourceRange(source: string, from: number, to: number, text: string) {
  const start = Math.max(0, Math.min(from, source.length))
  const end = Math.max(start, Math.min(to, source.length))
  const next = source.slice(0, start) + text + source.slice(end)
  if (next.length > TEXT_TEMPLATE_MAX_SOURCE_LENGTH) return null
  return { source: next, cursor: start + text.length }
}

/** Config of a widget turned back into static text: the template source becomes the text. */
export function staticTextConfig(config: WidgetConfig): WidgetConfig {
  const { textTemplate, ...rest } = config
  const template = getTextTemplate({ type: 'TEXT', config: { textTemplate } })
  return template ? { ...rest, text: unescapeTemplateText(template.source) } : rest
}

export type LegacyConversionChange = 'decimals' | 'transform' | 'rules' | 'invert' | 'write'

const TRANSFORM_KEYS = ['scale', 'offset', 'multiplier', 'min', 'max'] as const

function present(value: unknown): boolean {
  return value !== undefined && value !== null && value !== ''
}

/**
 * Template equivalent of a legacy `text` binding: the `{value}` format becomes
 * the surrounding text, decimals become `fixed`, and the static text that the
 * widget showed without a reading becomes the `fallback`. `changes` lists
 * what behaves differently or is dropped, so the user can confirm.
 */
export function convertLegacyTextBinding(
  binding: WidgetBinding,
  tag: { id: string; name: string },
  staticText: unknown,
): { template: TextTemplateConfig; changes: LegacyConversionChange[] } {
  const transform = (binding.transform ?? binding.config ?? {}) as WidgetConfig
  const changes: LegacyConversionChange[] = []
  const alias = aliasForTag({ source: '', variables: [] }, tag)
  const filters: string[] = []
  const decimals = transform.decimals
  if (
    typeof decimals === 'number' &&
    Number.isInteger(decimals) &&
    decimals >= 0 &&
    decimals <= TEXT_TEMPLATE_FIXED_MAX
  ) {
    filters.push(`fixed:${decimals}`)
    // The old rounding dropped trailing zeros (28.0 → 28); `fixed` keeps them.
    changes.push('decimals')
  }
  if (TRANSFORM_KEYS.some((key) => present(transform[key]))) changes.push('transform')
  if ((Array.isArray(transform.rules) && transform.rules.length > 0) || present(transform.defaultResult))
    changes.push('rules')
  if (transform.invert === true) changes.push('invert')
  if (binding.bindingType === 'TWO_WAY') changes.push('write')
  const format = typeof transform.format === 'string' && transform.format.includes('{value}') ? transform.format : null
  // Without a reading the old widget showed its whole static text; that only maps to `fallback` without a format.
  if (!format && typeof staticText === 'string' && staticText !== '')
    filters.push(`fallback:${quoteTemplateString(staticText)}`)
  const placeholder = `{{${[alias, ...filters].join(' | ')}}}`
  const source = format
    ? format
        .split('{value}')
        .map((part) => escapeTemplateText(part))
        .join(placeholder)
    : placeholder
  return { template: createTextTemplate(source, [{ alias, tagId: tag.id }]), changes }
}

/** Placeholder of `source` that starts at `from`, if any. */
export function placeholderStartingAt(source: string, from: number) {
  return getParsedTextTemplate(source).placeholders.find((placeholder) => placeholder.from === from)
}

/** Decimal places set by the `fixed` filter of a placeholder; `null` without one. */
export function placeholderDecimals(source: string, from: number): number | null {
  const fixed = placeholderStartingAt(source, from)?.filters.find((filter) => filter.name === 'fixed')
  const digits = fixed?.args[0]?.value
  return digits !== undefined && /^\d+$/.test(digits) ? Number(digits) : null
}

/**
 * Source after setting the decimal places of the placeholder at `from`
 * (`null` removes `fixed`). The other filters keep their text and order.
 */
export function setPlaceholderDecimals(source: string, from: number, decimals: number | null): string | null {
  const placeholder = placeholderStartingAt(source, from)
  if (!placeholder?.alias || !placeholder.closed) return null
  const others = placeholder.filters
    .filter((filter) => filter.name !== 'fixed')
    .map((filter) => source.slice(filter.from, filter.to))
  const filters = [...(decimals === null ? [] : [`fixed:${decimals}`]), ...others]
  const next = `{{${[placeholder.alias, ...filters].join(' | ')}}}`
  return replaceSourceRange(source, placeholder.from, placeholder.to, next)?.source ?? null
}

/** Placeholders of `alias` in the source (a link shared by several placeholders). */
export function templateAliasCount(source: string, alias: string): number {
  return getParsedTextTemplate(source).placeholders.filter((placeholder) => placeholder.alias === alias).length
}
