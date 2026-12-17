import type {
  ParsedTextTemplate,
  TextTemplateArg,
  TextTemplateFilter,
  TextTemplateIssue,
  TextTemplatePlaceholderSegment,
  TextTemplateSegment,
} from '../../types'
import {
  TEXT_TEMPLATE_FIXED_MAX,
  TEXT_TEMPLATE_MAX_PLACEHOLDERS,
  TEXT_TEMPLATE_MAX_SOURCE_LENGTH,
} from './text-template.constants'

/*
 * Grammar (v1), no expressions or code:
 *   placeholder := "{{" ws alias ( ws "|" ws filter )* ws "}}"
 *   filter      := name ( ws ":" ws arg )*
 *   arg         := "\"" ( char | "\\\"" | "\\\\" )* "\"" | integer/decimal | word
 * A placeholder (and a string argument) ends at the line end: an unclosed one
 * spoils only its own line. Outside placeholders `\{{` is a literal `{{`.
 */

type TokenKind = 'ident' | 'number' | 'string' | 'pipe' | 'colon' | 'other'

interface Token {
  kind: TokenKind
  value: string
  from: number
  to: number
}

const IDENT_START = /[A-Za-z_]/
const IDENT_PART = /[A-Za-z0-9_]/
const DIGIT = /[0-9]/

interface PlaceholderScan {
  tokens: Token[]
  /** Offset after `}}`, or of the line end / source end when unclosed. */
  end: number
  closed: boolean
  issues: TextTemplateIssue[]
}

/** Reads the tokens of a placeholder whose `{{` starts at `start`. */
function scanPlaceholder(source: string, start: number): PlaceholderScan {
  const tokens: Token[] = []
  const issues: TextTemplateIssue[] = []
  let index = start + 2
  while (index < source.length) {
    const char = source[index]
    if (char === '\n') break
    if (char === '}' && source[index + 1] === '}') return { tokens, end: index + 2, closed: true, issues }
    if (char === ' ' || char === '\t' || char === '\r') {
      index += 1
      continue
    }
    if (char === '|' || char === ':') {
      tokens.push({ kind: char === '|' ? 'pipe' : 'colon', value: char, from: index, to: index + 1 })
      index += 1
      continue
    }
    if (char === '"') {
      const from = index
      let value = ''
      index += 1
      let terminated = false
      while (index < source.length && source[index] !== '\n') {
        const current = source[index]
        if (current === '\\' && (source[index + 1] === '"' || source[index + 1] === '\\')) {
          value += source[index + 1]
          index += 2
          continue
        }
        if (current === '"') {
          terminated = true
          index += 1
          break
        }
        value += current
        index += 1
      }
      if (!terminated) {
        issues.push({ code: 'unterminatedString', from, to: index })
        return { tokens, end: index, closed: false, issues }
      }
      tokens.push({ kind: 'string', value, from, to: index })
      continue
    }
    if (DIGIT.test(char) || (char === '-' && DIGIT.test(source[index + 1] ?? ''))) {
      const from = index
      index += 1
      while (index < source.length && /[0-9.]/.test(source[index])) index += 1
      tokens.push({ kind: 'number', value: source.slice(from, index), from, to: index })
      continue
    }
    if (IDENT_START.test(char)) {
      const from = index
      index += 1
      while (index < source.length && IDENT_PART.test(source[index])) index += 1
      tokens.push({ kind: 'ident', value: source.slice(from, index), from, to: index })
      continue
    }
    // Any other character (`{`, `+`, `.`, letters outside ASCII, ...) is a single unexpected token.
    const width = char.codePointAt(0)! > 0xffff ? 2 : 1
    tokens.push({ kind: 'other', value: source.slice(index, index + width), from: index, to: index + width })
    index += width
  }
  return { tokens, end: index, closed: false, issues }
}

function argOf(token: Token): TextTemplateArg {
  return {
    kind: token.kind === 'string' ? 'string' : token.kind === 'number' ? 'number' : 'word',
    value: token.value,
    from: token.from,
    to: token.to,
  }
}

function validateFilter(filter: TextTemplateFilter, last: boolean, issues: TextTemplateIssue[]) {
  const range = { from: filter.from, to: filter.to }
  const strings = filter.args.every((arg) => arg.kind === 'string')
  switch (filter.name) {
    case 'fixed': {
      const arg = filter.args[0]
      const digits = arg?.kind === 'number' && /^\d+$/.test(arg.value) ? Number(arg.value) : NaN
      if (filter.args.length !== 1 || !(digits >= 0 && digits <= TEXT_TEMPLATE_FIXED_MAX))
        issues.push({ code: 'fixedArg', ...range, params: { max: TEXT_TEMPLATE_FIXED_MAX } })
      return
    }
    case 'bool':
      if (filter.args.length !== 2 || !strings) issues.push({ code: 'boolArgs', ...range })
      return
    case 'duration':
      if (filter.args.length !== 0) issues.push({ code: 'durationArgs', ...range })
      return
    case 'map':
      // Pairs "value":"text"; the value side is compared as text with the tag value.
      if (filter.args.length < 2 || filter.args.length % 2 !== 0 || !strings) issues.push({ code: 'mapArgs', ...range })
      return
    case 'fallback':
      if (filter.args.length !== 1 || !strings) issues.push({ code: 'fallbackArg', ...range })
      if (!last) issues.push({ code: 'fallbackNotLast', ...range })
      return
    default:
      issues.push({ code: 'unknownFilter', ...range, params: { name: filter.name } })
  }
}

function buildPlaceholder(start: number, scan: PlaceholderScan): TextTemplatePlaceholderSegment {
  const issues = [...scan.issues]
  const placeholder: TextTemplatePlaceholderSegment = {
    type: 'placeholder',
    from: start,
    to: scan.end,
    closed: scan.closed,
    filters: [],
    issues,
  }
  const tokens = scan.tokens
  let index = 0
  const first = tokens[0]
  if (!first || first.kind === 'pipe' || first.kind === 'colon') {
    issues.push({ code: 'missingAlias', from: start, to: scan.end })
  } else {
    // `1abc` lexes as number + ident; report the whole run as one bad alias.
    let aliasTo = first.to
    let next = 1
    while (
      next < tokens.length &&
      ['ident', 'number', 'other'].includes(tokens[next].kind) &&
      tokens[next].from === aliasTo
    ) {
      aliasTo = tokens[next].to
      next += 1
    }
    if (first.kind === 'ident' && next === 1) {
      placeholder.alias = first.value
    } else {
      issues.push({ code: 'invalidAlias', from: first.from, to: aliasTo })
    }
    placeholder.aliasFrom = first.from
    placeholder.aliasTo = aliasTo
    index = next
  }
  while (index < tokens.length) {
    const token = tokens[index]
    if (token.kind !== 'pipe') {
      issues.push({ code: 'unexpectedToken', from: token.from, to: token.to, params: { token: token.value } })
      index += 1
      continue
    }
    const name = tokens[index + 1]
    if (!name || name.kind !== 'ident') {
      issues.push({ code: 'missingFilter', from: token.from, to: name?.to ?? token.to })
      index += name && name.kind !== 'pipe' ? 2 : 1
      continue
    }
    const filter: TextTemplateFilter = { name: name.value, args: [], from: name.from, to: name.to }
    index += 2
    while (tokens[index]?.kind === 'colon') {
      const arg = tokens[index + 1]
      if (!arg || arg.kind === 'pipe' || arg.kind === 'colon' || arg.kind === 'other') {
        issues.push({ code: 'unexpectedToken', from: tokens[index].from, to: tokens[index].to, params: { token: ':' } })
        index += 1
        break
      }
      filter.args.push(argOf(arg))
      filter.to = arg.to
      index += 2
    }
    placeholder.filters.push(filter)
  }
  placeholder.filters.forEach((filter, position) =>
    validateFilter(filter, position === placeholder.filters.length - 1, issues),
  )
  if (!scan.closed) issues.push({ code: 'unclosed', from: start, to: scan.end })
  return placeholder
}

/** Splits a template source into text and placeholders with source ranges. Pure; see `getParsedTextTemplate`. */
export function parseTextTemplate(source: string): ParsedTextTemplate {
  const segments: TextTemplateSegment[] = []
  const placeholders: TextTemplatePlaceholderSegment[] = []
  const issues: TextTemplateIssue[] = []
  if (source.length > TEXT_TEMPLATE_MAX_SOURCE_LENGTH)
    issues.push({
      code: 'tooLong',
      from: TEXT_TEMPLATE_MAX_SOURCE_LENGTH,
      to: source.length,
      params: { max: TEXT_TEMPLATE_MAX_SOURCE_LENGTH },
    })
  let text = ''
  let textFrom = 0
  let index = 0
  const flushText = (to: number) => {
    if (to > textFrom) segments.push({ type: 'text', value: text, from: textFrom, to })
    text = ''
  }
  while (index < source.length) {
    if (source[index] === '\\' && source.startsWith('{{', index + 1)) {
      text += '{{'
      index += 3
      continue
    }
    if (source.startsWith('{{', index)) {
      flushText(index)
      const scan = scanPlaceholder(source, index)
      const placeholder = buildPlaceholder(index, scan)
      if (placeholders.length >= TEXT_TEMPLATE_MAX_PLACEHOLDERS)
        placeholder.issues.push({
          code: 'tooManyPlaceholders',
          from: placeholder.from,
          to: placeholder.to,
          params: { max: TEXT_TEMPLATE_MAX_PLACEHOLDERS },
        })
      segments.push(placeholder)
      placeholders.push(placeholder)
      index = scan.end
      textFrom = index
      continue
    }
    text += source[index]
    index += 1
  }
  flushText(source.length)
  return { source, segments, placeholders, issues }
}

const CACHE_LIMIT = 200
const cache = new Map<string, ParsedTextTemplate>()

/**
 * Cached `parseTextTemplate`: live value updates re-render widgets without
 * re-parsing, and editor decorations share the result with the renderer.
 * Treat the result as read-only.
 */
export function getParsedTextTemplate(source: string): ParsedTextTemplate {
  const cached = cache.get(source)
  if (cached) {
    // Refresh the entry so frequently used templates stay cached.
    cache.delete(source)
    cache.set(source, cached)
    return cached
  }
  const parsed = parseTextTemplate(source)
  cache.set(source, parsed)
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value as string)
  return parsed
}

/** Makes plain text safe as a template source: `{{` stays literal. */
export function escapeTemplateText(text: string): string {
  return text.replace(/\{\{/g, '\\{{')
}

/** Inverse of `escapeTemplateText` for text segments: `\{{` back to `{{`. */
export function unescapeTemplateText(source: string): string {
  return source.replace(/\\\{\{/g, '{{')
}

/** Placeholder that contains `offset` (inclusive at both ends, so a caret right after `}}` counts). */
export function placeholderAt(parsed: ParsedTextTemplate, offset: number): TextTemplatePlaceholderSegment | undefined {
  return parsed.placeholders.find((placeholder) => offset >= placeholder.from && offset <= placeholder.to)
}
