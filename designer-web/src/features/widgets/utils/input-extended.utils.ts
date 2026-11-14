/** `inputType` values rendered by the extended input (everything but text, password and number). */
export type ExtendedInputType = 'multiline' | 'date' | 'month' | 'time' | 'datetime' | 'search'

export const EXTENDED_INPUT_TYPES: readonly ExtendedInputType[] = [
  'multiline',
  'date',
  'month',
  'time',
  'datetime',
  'search',
]

/** Debounce of a search input before its text is written to the tag. */
export const SEARCH_DEBOUNCE_MS = 250

export const DEFAULT_MULTILINE_ROWS = 3
export const MAX_MULTILINE_ROWS = 30

export type DateInputType = 'date' | 'month' | 'time' | 'datetime'

export function extendedInputType(config: Record<string, unknown>): ExtendedInputType | null {
  return EXTENDED_INPUT_TYPES.find((type) => type === config.inputType) ?? null
}

export function isDateInputType(type: string | null): type is DateInputType {
  return type === 'date' || type === 'month' || type === 'time' || type === 'datetime'
}

/** Native `<input type>` of a date input type; the value format is ISO (`YYYY-MM-DD`, `YYYY-MM`, `HH:mm`, `YYYY-MM-DDTHH:mm`). */
export function nativeDateType(type: DateInputType): 'date' | 'month' | 'time' | 'datetime-local' {
  return type === 'datetime' ? 'datetime-local' : type
}

export function multilineRows(config: Record<string, unknown>): number {
  const rows = config.rows
  if (typeof rows !== 'number' || !Number.isFinite(rows)) return DEFAULT_MULTILINE_ROWS
  return Math.min(MAX_MULTILINE_ROWS, Math.max(1, Math.floor(rows)))
}

/** Optional `min` / `max` of a date input: non-empty strings only. */
export function dateLimit(config: Record<string, unknown>, key: 'min' | 'max'): string | undefined {
  const value = config[key]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

/** Whether an ISO date/time `value` lies within the config limits (ISO strings compare chronologically); empty always passes. */
export function withinDateLimits(value: string, config: Record<string, unknown>): boolean {
  if (value === '') return true
  const min = dateLimit(config, 'min')
  const max = dateLimit(config, 'max')
  return !(min && value < min) && !(max && value > max)
}
