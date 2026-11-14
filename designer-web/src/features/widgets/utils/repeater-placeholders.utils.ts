/*
 * `{{field}}` placeholders of REPEATER item templates. Inside the child widgets
 * of a REPEATER, config strings and event action params may name a field of
 * the current item (`{{name}}`, nested `{{motor.speed}}`, array element
 * `{{values.0}}`) or its position `{{index}}` (0-based). A field the item does
 * not have becomes an empty string.
 */

export type RepeaterItem = Record<string, unknown>

const PLACEHOLDER_RE = /\{\{\s*([A-Za-z_$][\w$]*(?:\.[\w$]+)*)\s*\}\}/g
const SINGLE_PLACEHOLDER_RE = /^\{\{\s*([A-Za-z_$][\w$]*(?:\.[\w$]+)*)\s*\}\}$/
/** Nested config deeper than this is left as is (configs are shallow; guards against cycles). */
const MAX_DEPTH = 8

/** Value of `path` in the item; `index` is the item position. */
export function itemFieldValue(item: RepeaterItem, path: string, index: number): unknown {
  if (path === 'index') return index
  let current: unknown = item
  for (const segment of path.split('.')) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[segment]
  }
  return current
}

function asText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value)
  try {
    return JSON.stringify(value) ?? ''
  } catch {
    return ''
  }
}

/** `text` with every placeholder replaced by the item value as text. */
export function fillPlaceholders(text: string, item: RepeaterItem, index: number): string {
  if (!text.includes('{{')) return text
  return text.replace(PLACEHOLDER_RE, (_match, path: string) => asText(itemFieldValue(item, path, index)))
}

/**
 * `value` with the placeholders of every string inside it filled. Objects and
 * arrays are copied only when something changed. With `keepType`, a string
 * that is exactly one placeholder takes the item value itself when it is a
 * number or boolean (a WRITE_TAG value of `{{setpoint}}` writes the number).
 */
export function fillPlaceholdersDeep<T>(value: T, item: RepeaterItem, index: number, keepType = false, depth = 0): T {
  if (typeof value === 'string') {
    if (!value.includes('{{')) return value
    if (keepType) {
      const single = SINGLE_PLACEHOLDER_RE.exec(value)
      const raw = single ? itemFieldValue(item, single[1], index) : undefined
      if (typeof raw === 'number' || typeof raw === 'boolean') return raw as T
    }
    return fillPlaceholders(value, item, index) as T
  }
  if (depth >= MAX_DEPTH || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    let changed = false
    const next = value.map((entry: unknown) => {
      const filled = fillPlaceholdersDeep(entry, item, index, keepType, depth + 1)
      if (filled !== entry) changed = true
      return filled
    })
    return (changed ? next : value) as T
  }
  let changed = false
  const next: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const filled = fillPlaceholdersDeep(entry, item, index, keepType, depth + 1)
    if (filled !== entry) changed = true
    next[key] = filled
  }
  return (changed ? next : value) as T
}
