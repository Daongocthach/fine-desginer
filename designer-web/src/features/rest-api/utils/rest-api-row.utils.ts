import type { RestRow } from '../types/rest-api.types'

let rowSeq = 0

/** A table line with an id that stays unique for the life of the page (React keys). */
export function createRestRow(key = '', value = '', enabled = true): RestRow {
  rowSeq += 1
  return { id: `rest-row-${rowSeq}`, key, value, enabled }
}

/** Lines of a stored header record; values are stored as text. */
export function rowsFromRecord(record: Record<string, unknown> | null | undefined): RestRow[] {
  return Object.entries(record ?? {}).map(([key, value]) => createRestRow(key, String(value ?? '')))
}

/** The enabled lines with a name, as the record sent to the server. Values are trimmed like the server does. */
export function enabledRecord(rows: readonly RestRow[]): Record<string, string> {
  return Object.fromEntries(
    rows.filter((row) => row.enabled && row.key.trim()).map((row) => [row.key.trim(), row.value.trim()]),
  )
}

export function updateRestRow(rows: readonly RestRow[], id: string, patch: Partial<Omit<RestRow, 'id'>>): RestRow[] {
  return rows.map((row) => (row.id === id ? { ...row, ...patch } : row))
}

export function removeRestRow(rows: readonly RestRow[], id: string): RestRow[] {
  return rows.filter((row) => row.id !== id)
}
