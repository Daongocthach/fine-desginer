import { createRestRow } from './rest-api-row.utils'
import type { RestRow } from '../types/rest-api.types'

/** The URL cut at `?` (query) and `#` (fragment). Variables are kept as typed. */
function splitUrl(url: string) {
  const hashAt = url.indexOf('#')
  const hash = hashAt >= 0 ? url.slice(hashAt) : ''
  const beforeHash = hashAt >= 0 ? url.slice(0, hashAt) : url
  const queryAt = beforeHash.indexOf('?')
  return queryAt >= 0
    ? { base: beforeHash.slice(0, queryAt), query: beforeHash.slice(queryAt + 1), hash }
    : { base: beforeHash, query: '', hash }
}

function decodePart(text: string): string {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/** Encodes a query part, but leaves each `{{variable}}` token as typed so variables stay visible in the URL. */
function encodePart(text: string): string {
  return text
    .split(/(\{\{[^{}]*\}\})/)
    .map((piece, index) => (index % 2 === 1 ? piece : encodeURIComponent(piece)))
    .join('')
}

/**
 * Query lines of a URL. `previous` is the table before the edit: its enabled
 * lines keep their ids (in order) and its disabled lines are kept at the end,
 * since a disabled line is not in the URL.
 */
export function paramsFromUrl(url: string, previous: readonly RestRow[] = []): RestRow[] {
  const reusable = previous.filter((row) => row.enabled)
  const parsed = splitUrl(url)
    .query.split('&')
    .filter(Boolean)
    .map((segment) => {
      const equalAt = segment.indexOf('=')
      return equalAt >= 0
        ? [decodePart(segment.slice(0, equalAt)), decodePart(segment.slice(equalAt + 1))]
        : [decodePart(segment), '']
    })
  const enabled = parsed.map(([key = '', value = ''], index) => ({
    ...(reusable[index] ?? createRestRow()),
    key,
    value,
    enabled: true,
  }))
  return [...enabled, ...previous.filter((row) => !row.enabled)]
}

/** The URL with the enabled lines (those with a name) as its query. Keeps the base and the fragment. */
export function urlWithParams(url: string, rows: readonly RestRow[]): string {
  const { base, hash } = splitUrl(url)
  const query = rows
    .filter((row) => row.enabled && row.key.trim())
    .map((row) => `${encodePart(row.key.trim())}=${encodePart(row.value)}`)
    .join('&')
  return `${base}${query ? `?${query}` : ''}${hash}`
}
