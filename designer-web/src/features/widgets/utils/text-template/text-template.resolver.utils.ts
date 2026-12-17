import type { TagValueSnapshot, TagValueState } from '@/features/tags/types/tag-value.types'
import type {
  DesignerWidget,
  ParsedTextTemplate,
  TextTemplateArg,
  TextTemplateConfig,
  TextTemplateIssue,
  TextTemplatePlaceholderSegment,
  TextTemplateResolution,
  TextTemplateVariable,
} from '../../types'
import {
  TEXT_TEMPLATE_ALIAS_MAX_LENGTH,
  TEXT_TEMPLATE_ALIAS_PATTERN,
  TEXT_TEMPLATE_MAX_SOURCE_LENGTH,
  TEXT_TEMPLATE_MAX_VARIABLES,
  TEXT_TEMPLATE_MISSING_TEXT,
  TEXT_TEMPLATE_VERSION,
} from './text-template.constants'
import { getParsedTextTemplate } from './text-template.parser.utils'
import { DEFAULT_VALUE_DECIMALS } from '@/features/widgets/utils/widget-values.utils'

function isVariable(value: unknown): value is TextTemplateVariable {
  if (!value || typeof value !== 'object') return false
  const { alias, tagId } = value as Record<string, unknown>
  return (
    typeof alias === 'string' &&
    alias.length <= TEXT_TEMPLATE_ALIAS_MAX_LENGTH &&
    TEXT_TEMPLATE_ALIAS_PATTERN.test(alias) &&
    typeof tagId === 'string' &&
    tagId.length > 0
  )
}

/** Reads a stored template defensively; anything malformed counts as "no template". */
export function readTextTemplate(value: unknown): TextTemplateConfig | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const candidate = value as Record<string, unknown>
  if (candidate.version !== TEXT_TEMPLATE_VERSION || typeof candidate.source !== 'string') return undefined
  const variables = Array.isArray(candidate.variables) ? candidate.variables.filter(isVariable) : []
  const seen = new Set<string>()
  return {
    version: TEXT_TEMPLATE_VERSION,
    source: candidate.source,
    // First mapping of an alias wins, the same rule as `aliasMap`.
    variables: variables.filter((variable) => !seen.has(variable.alias) && Boolean(seen.add(variable.alias))),
  }
}

function isTextWidget(widget: Pick<DesignerWidget, 'type'>): boolean {
  return widget.type.toUpperCase() === 'TEXT'
}

/**
 * Template of a TEXT widget, or undefined (legacy text). Validated objects are
 * cached per stored object, so renders and comparators do not rebuild them.
 */
const templateCache = new WeakMap<object, TextTemplateConfig | null>()
export function getTextTemplate(widget: Pick<DesignerWidget, 'type' | 'config'>): TextTemplateConfig | undefined {
  if (!isTextWidget(widget)) return undefined
  const stored = widget.config?.textTemplate
  if (!stored || typeof stored !== 'object') return undefined
  if (templateCache.has(stored)) return templateCache.get(stored) ?? undefined
  const template = readTextTemplate(stored)
  templateCache.set(stored, template ?? null)
  return template
}

function aliasMap(variables: readonly TextTemplateVariable[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const variable of variables) if (!map.has(variable.alias)) map.set(variable.alias, variable.tagId)
  return map
}

/** Placeholders that can be resolved: no syntax issue. */
function validPlaceholders(parsed: ParsedTextTemplate): TextTemplatePlaceholderSegment[] {
  return parsed.placeholders.filter((placeholder) => placeholder.issues.length === 0 && placeholder.alias)
}

/**
 * Tag IDs read by the template: linked aliases of valid placeholders only.
 * Kept-but-unused mappings and broken placeholders are not subscribed.
 */
const tagIdsCache = new WeakMap<TextTemplateConfig, string[]>()
export function textTemplateTagIds(template: TextTemplateConfig | undefined): string[] {
  if (!template) return []
  const cached = tagIdsCache.get(template)
  if (cached) return cached
  const parsed = getParsedTextTemplate(template.source)
  const map = aliasMap(template.variables)
  const ids = new Set<string>()
  for (const placeholder of validPlaceholders(parsed)) {
    const tagId = map.get(placeholder.alias!)
    if (tagId) ids.add(tagId)
  }
  const result = Array.from(ids).sort()
  tagIdsCache.set(template, result)
  return result
}

/** Syntax issues plus one `unbound` issue per placeholder of an unlinked alias. */
export function textTemplateIssues(template: Pick<TextTemplateConfig, 'source' | 'variables'>): TextTemplateIssue[] {
  const parsed = getParsedTextTemplate(template.source)
  const map = aliasMap(template.variables)
  const issues: TextTemplateIssue[] = [...parsed.issues]
  for (const placeholder of parsed.placeholders) {
    issues.push(...placeholder.issues)
    if (placeholder.issues.length === 0 && placeholder.alias && !map.has(placeholder.alias))
      issues.push({
        code: 'unbound',
        from: placeholder.from,
        to: placeholder.to,
        params: { alias: placeholder.alias },
      })
  }
  return issues
}

/** Good, uncertain, forced or absent quality is usable; only `Bad…` is not. */
function usableReading(reading: TagValueState | undefined): boolean {
  if (!reading || reading.value === null || reading.value === undefined) return false
  return !(typeof reading.quality === 'string' && reading.quality.trim().toLowerCase().startsWith('bad'))
}

function formatFixed(value: number, digits: number): string {
  const text = value.toFixed(digits)
  // -0.04 with fixed:1 is "-0.0"; show it as "0.0".
  return /^-0(\.0+)?$/.test(text) ? text.slice(1) : text
}

/** Index of the key argument of the first `map` pair whose key equals `key`, or -1. */
function filterPairIndex(args: TextTemplateArg[], key: string): number {
  for (let index = 0; index + 1 < args.length; index += 2) if (args[index].value === key) return index
  return -1
}

/** Seconds as `1h 59m`, `12m 05s` or `45s` (`duration` filter). */
export function formatDuration(seconds: number): string {
  const total = Math.floor(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, '0')}m`
  if (minutes > 0) return `${minutes}m ${String(secs).padStart(2, '0')}s`
  return `${secs}s`
}

/** Text of one valid placeholder, or undefined when the value is unavailable for its filters. */
function applyFilters(placeholder: TextTemplatePlaceholderSegment, reading: TagValueState | undefined) {
  let available = usableReading(reading)
  let value: unknown = reading?.value
  let fallback: string | undefined
  for (const filter of placeholder.filters) {
    if (filter.name === 'fallback') {
      fallback = filter.args[0].value
      continue
    }
    if (!available) continue
    if (filter.name === 'fixed') {
      if (typeof value === 'number' && Number.isFinite(value)) value = formatFixed(value, Number(filter.args[0].value))
      else available = false
    } else if (filter.name === 'map') {
      // Equal values only: the first pair whose value matches the reading gives the text; no match is unavailable.
      const key = typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean' ? String(value) : undefined
      const pair = key === undefined ? -1 : filterPairIndex(filter.args, key)
      if (pair < 0) available = false
      else value = filter.args[pair + 1].value
    } else if (filter.name === 'duration') {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) value = formatDuration(value)
      else available = false
    } else if (filter.name === 'bool') {
      // Only real booleans and the numbers 1/0; the string "false" is not coerced.
      if (value === true || value === 1) value = filter.args[0].value
      else if (value === false || value === 0) value = filter.args[1].value
      else available = false
    }
  }
  // Numbers without a `fixed` filter show with the default decimals.
  if (available && typeof value === 'number')
    return { text: formatFixed(value, DEFAULT_VALUE_DECIMALS), available: true }
  if (available && (typeof value === 'string' || typeof value === 'boolean'))
    return { text: String(value), available: true }
  return { text: fallback ?? TEXT_TEMPLATE_MISSING_TEXT, available: false }
}

/**
 * Renders a template as plain text. Invalid placeholders become `--`, the
 * static text around them is kept; nothing is evaluated as code.
 */
export function resolveTextTemplate(
  template: Pick<TextTemplateConfig, 'source' | 'variables'>,
  snapshot: TagValueSnapshot | undefined,
): TextTemplateResolution {
  const parsed = getParsedTextTemplate(template.source)
  const map = aliasMap(template.variables)
  const bound: string[] = []
  const missing: string[] = []
  const unbound: string[] = []
  const pushOnce = (list: string[], alias: string) => {
    if (!list.includes(alias)) list.push(alias)
  }
  let text = ''
  for (const segment of parsed.segments) {
    if (segment.type === 'text') {
      text += segment.value
      continue
    }
    if (segment.issues.length > 0 || !segment.alias) {
      text += TEXT_TEMPLATE_MISSING_TEXT
      continue
    }
    const tagId = map.get(segment.alias)
    if (!tagId) {
      pushOnce(unbound, segment.alias)
      text += applyFilters(segment, undefined).text
      continue
    }
    pushOnce(bound, segment.alias)
    const result = applyFilters(segment, snapshot?.[tagId])
    if (!usableReading(snapshot?.[tagId])) pushOnce(missing, segment.alias)
    text += result.text
  }
  const status =
    bound.length === 0 ? 'static' : missing.length === 0 ? 'ok' : missing.length === bound.length ? 'none' : 'partial'
  return { text, status, boundAliases: bound, missingAliases: missing, unboundAliases: unbound }
}

/** Aliases used by placeholders of the source, in order of first use. */
export function templateAliases(source: string): string[] {
  const aliases: string[] = []
  for (const placeholder of getParsedTextTemplate(source).placeholders)
    if (placeholder.alias && !aliases.includes(placeholder.alias)) aliases.push(placeholder.alias)
  return aliases
}

/** Links `alias` to `tagId` (all uses of the alias share the link). Drops unused links when full. */
export function setTemplateVariable(template: TextTemplateConfig, alias: string, tagId: string): TextTemplateConfig {
  let variables = template.variables.filter((variable) => variable.alias !== alias)
  if (variables.length >= TEXT_TEMPLATE_MAX_VARIABLES) {
    const used = new Set(templateAliases(template.source))
    variables = variables.filter((variable) => used.has(variable.alias))
  }
  return { ...template, variables: [...variables, { alias, tagId }] }
}

export function removeTemplateVariable(template: TextTemplateConfig, alias: string): TextTemplateConfig {
  return { ...template, variables: template.variables.filter((variable) => variable.alias !== alias) }
}

export function createTextTemplate(source: string, variables: TextTemplateVariable[] = []): TextTemplateConfig {
  return { version: TEXT_TEMPLATE_VERSION, source: source.slice(0, TEXT_TEMPLATE_MAX_SOURCE_LENGTH), variables }
}
