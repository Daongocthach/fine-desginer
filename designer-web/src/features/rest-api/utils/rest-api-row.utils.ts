import type { HttpApiFormField } from '@/features/datasources/services/http-api.service'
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

/** Lines of a stored `formFields` list; a line without `enabled` counts as on. */
export function rowsFromFormFields(value: unknown): RestRow[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const field = item as Record<string, unknown>
    return [createRestRow(String(field.key ?? ''), String(field.value ?? ''), field.enabled !== false)]
  })
}

/** Lines as saved: blank keys dropped, keys trimmed, the enabled flag kept so the table reads back the same. */
export function formFieldsOf(rows: readonly RestRow[]): HttpApiFormField[] {
  return rows
    .filter((row) => row.key.trim())
    .map((row) => ({ key: row.key.trim(), value: row.value, enabled: row.enabled }))
}

/** The fields a form body sends: enabled lines with a key. */
export function sentFormFields(rows: readonly RestRow[]): HttpApiFormField[] {
  return formFieldsOf(rows).filter((field) => field.enabled)
}

export function updateRestRow(rows: readonly RestRow[], id: string, patch: Partial<Omit<RestRow, 'id'>>): RestRow[] {
  return rows.map((row) => (row.id === id ? { ...row, ...patch } : row))
}

export function removeRestRow(rows: readonly RestRow[], id: string): RestRow[] {
  return rows.filter((row) => row.id !== id)
}
