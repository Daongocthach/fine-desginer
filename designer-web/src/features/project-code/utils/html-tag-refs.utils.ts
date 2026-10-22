import type { Tag } from '@/features/tags/types'
import type { WidgetConfig } from '@/features/widgets/types'

/**
 * A tag an HTML widget reads or writes by name (`fine.readTag('Tank1.Level')`,
 * `data-tag="Tank1.Level"`), resolved to its id when the HTML is saved. Kept in
 * `config.htmlTagRefs`, so the runtime, the server's tag access and the tag
 * cross-reference see the tags like any other widget reference.
 */
export interface HtmlTagRef {
  name: string
  tagId: string
  /** Written by `fine.writeTag`. */
  write?: true
}

/** Tag names an HTML source names literally. */
export interface HtmlTagScan {
  /** Names in order of first use, each once. */
  names: string[]
  /** Names passed to `fine.writeTag`. */
  writes: Set<string>
  /** A `fine.*` call with a computed name (`'Pump' + i`), which cannot be listed. */
  dynamic: boolean
}

export const MAX_HTML_TAG_REFS = 200
const MAX_NAME_LENGTH = 300

const STRING_RE = /(['"`])((?:\\.|(?!\1)[^\\\n])*)\1/g
const CALL_RE = /\bfine\s*\.\s*(readTag|writeTag|subscribe)\s*\(\s*/g
const DATA_TAG_RE = /\bdata-tag\s*=\s*(["'])([^"'\n]*)\1/g

function unescape(text: string): string {
  return text.replace(/\\(.)/g, '$1')
}

/** A tag name written literally in HTML, with its offsets (inside the quotes) in the source. */
export interface HtmlTagLiteral {
  name: string
  start: number
  end: number
  write: boolean
}

/**
 * Literal names of `fine.*` calls and `data-tag` attributes in `source`, in
 * source order, plus whether a call names a tag that is computed at runtime.
 */
export function htmlTagLiterals(source: string): { literals: HtmlTagLiteral[]; dynamic: boolean } {
  const literals: HtmlTagLiteral[] = []
  let dynamic = false
  const add = (raw: string, start: number, write: boolean) =>
    literals.push({ name: unescape(raw), start, end: start + raw.length, write })
  const templated = (quote: string, body: string) => quote === '`' && body.includes('${')
  for (const match of source.matchAll(DATA_TAG_RE))
    add(match[2], (match.index ?? 0) + match[0].indexOf(match[1]) + 1, false)
  for (const match of source.matchAll(CALL_RE)) {
    const fn = match[1]
    const offset = (match.index ?? 0) + match[0].length
    const rest = source.slice(offset)
    // `subscribe` takes a name or a list of names; the others a single name.
    if (fn === 'subscribe' && rest.startsWith('[')) {
      const end = rest.indexOf(']')
      const list = end < 0 ? '' : rest.slice(1, end)
      const items = [...list.matchAll(STRING_RE)]
      const leftover = list.replace(STRING_RE, '').replace(/[\s,]/g, '')
      if (end < 0 || leftover || items.some((item) => templated(item[1], item[2]))) dynamic = true
      for (const item of items)
        if (!templated(item[1], item[2])) add(item[2], offset + 1 + (item.index ?? 0) + 1, false)
      continue
    }
    const literal = /^(['"`])((?:\\.|(?!\1)[^\\\n])*)\1\s*[,)]/.exec(rest)
    if (!literal || templated(literal[1], literal[2])) {
      dynamic = true
      continue
    }
    add(literal[2], offset + 1, fn === 'writeTag')
  }
  literals.sort((left, right) => left.start - right.start)
  return { literals, dynamic }
}

/** Literal names of `fine.*` calls and `data-tag` attributes in `source`. */
export function scanHtmlTagNames(source: string): HtmlTagScan {
  const { literals, dynamic } = htmlTagLiterals(source)
  const names: string[] = []
  const seen = new Set<string>()
  const writes = new Set<string>()
  for (const literal of literals) {
    const name = literal.name.trim()
    if (!name || name.length > MAX_NAME_LENGTH) continue
    if (!seen.has(name)) {
      seen.add(name)
      names.push(name)
    }
    if (literal.write) writes.add(name)
  }
  return { names: names.slice(0, MAX_HTML_TAG_REFS), writes, dynamic }
}

/** Where the cursor is when the text before it ends in a place that takes a tag name. */
export type HtmlTagCompletionContext =
  { kind: 'method'; prefix: string } | { kind: 'tag'; write: boolean; prefix: string }

/** What to suggest at the end of `before` (the source up to the cursor). */
export function htmlTagCompletionContext(before: string): HtmlTagCompletionContext | undefined {
  const name = /\bfine\s*\.\s*(readTag|writeTag|subscribe)\s*\(\s*(['"`])([^'"`\n]*)$/.exec(before)
  if (name) return { kind: 'tag', write: name[1] === 'writeTag', prefix: name[3] }
  // In a list of names: an open string once the complete ones are taken out.
  const list = /\bfine\s*\.\s*subscribe\s*\(\s*\[([^\]]*)$/.exec(before)
  const open = list && /(['"`])([^'"`\n]*)$/.exec(list[1].replace(STRING_RE, ''))
  if (open) return { kind: 'tag', write: false, prefix: open[2] }
  const attribute = /\bdata-tag\s*=\s*(["'])([^"'\n]*)$/.exec(before)
  if (attribute) return { kind: 'tag', write: false, prefix: attribute[2] }
  const method = /\bfine\s*\.\s*(\w*)$/.exec(before)
  if (method) return { kind: 'method', prefix: method[1] }
  return undefined
}

export type HtmlTagStatus = 'ok' | 'missing' | 'ambiguous'

/** The tag a name refers to; a name shared by several tags of the project is ambiguous. */
export function findHtmlTag(name: string, tags: readonly Tag[]): { tag?: Tag; status: HtmlTagStatus } {
  const matches = tags.filter((tag) => tag.name === name)
  if (matches.length === 1) return { tag: matches[0], status: 'ok' }
  return { status: matches.length > 1 ? 'ambiguous' : 'missing' }
}

/** References of the names in `scan` that name a tag of `tags`. */
export function resolveHtmlTagRefs(scan: HtmlTagScan, tags: readonly Tag[]): HtmlTagRef[] {
  const refs: HtmlTagRef[] = []
  for (const name of scan.names) {
    const { tag } = findHtmlTag(name, tags)
    if (tag) refs.push({ name, tagId: tag.id, ...(scan.writes.has(name) ? { write: true as const } : {}) })
  }
  return refs
}

/** Saved references of an HTML widget; malformed entries are dropped. */
export function htmlTagRefsOf(config: WidgetConfig | undefined): HtmlTagRef[] {
  const raw = config?.htmlTagRefs
  if (!Array.isArray(raw)) return []
  const refs: HtmlTagRef[] = []
  for (const item of raw.slice(0, MAX_HTML_TAG_REFS)) {
    if (!item || typeof item !== 'object') continue
    const { name, tagId, write } = item as Record<string, unknown>
    if (typeof name === 'string' && name && typeof tagId === 'string' && tagId)
      refs.push({ name, tagId, ...(write === true ? { write: true as const } : {}) })
  }
  return refs
}

export function sameHtmlTagRefs(left: readonly HtmlTagRef[], right: readonly HtmlTagRef[]): boolean {
  return (
    left.length === right.length &&
    left.every(
      (ref, index) =>
        ref.name === right[index].name && ref.tagId === right[index].tagId && !ref.write === !right[index].write,
    )
  )
}

/** IDs of the tags an HTML widget reads (every reference, written ones included). */
export function htmlTagRefIds(config: WidgetConfig | undefined): string[] {
  return htmlTagRefsOf(config).map((ref) => ref.tagId)
}
