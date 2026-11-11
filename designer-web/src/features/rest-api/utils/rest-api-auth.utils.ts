import type { HttpApiAuth, HttpApiSaveToVariable } from '@/features/datasources/services/http-api.service'
import { REST_SAVE_ROWS_MAX, REST_TOKEN_PREVIEW_LENGTH } from '../constants/rest-api.constants'
import type { RestSaveRow } from '../types/rest-api.types'

let saveRowSeq = 0

/** A line of "Lưu vào biến" with an id that stays unique for the life of the page. */
export function createSaveRow(path = '', variable = ''): RestSaveRow {
  saveRowSeq += 1
  return { id: `rest-save-row-${saveRowSeq}`, path, variable }
}

/** Auth as stored; a config without `auth` (saved before auth existed) reads as no auth. */
export function authFromConfig(value: unknown): HttpApiAuth {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { type: 'none' }
  const record = value as Record<string, unknown>
  const text = (key: string) => (typeof record[key] === 'string' ? (record[key] as string) : undefined)
  if (record.type !== 'bearer') return { type: 'none' }
  return {
    type: 'bearer',
    ...optional('variable', text('variable')),
    ...optional('loginFunction', text('loginFunction')),
    ...optional('refreshFunction', text('refreshFunction')),
  }
}

/** Auth as written to the config: `none` alone; `bearer` with the names that are set. */
export function authToConfig(auth: HttpApiAuth): HttpApiAuth {
  if (auth.type !== 'bearer') return { type: 'none' }
  return {
    type: 'bearer',
    ...optional('variable', auth.variable?.trim()),
    ...optional('loginFunction', auth.loginFunction?.trim()),
    ...optional('refreshFunction', auth.refreshFunction?.trim()),
  }
}

function optional(key: string, value: string | undefined): Record<string, string> {
  return value ? { [key]: value } : {}
}

/** Lines of a stored `saveToVariables` list; anything that is not a valid line is skipped. */
export function saveRowsFromConfig(value: unknown): RestSaveRow[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object') return []
    const line = item as Record<string, unknown>
    return [createSaveRow(String(line.path ?? ''), String(line.variable ?? ''))]
  })
}

/** Complete lines (path and variable both set), trimmed, at most the server limit. */
export function saveRowsToConfig(rows: readonly RestSaveRow[]): HttpApiSaveToVariable[] {
  return rows
    .map((row) => ({ path: row.path.trim(), variable: row.variable.trim() }))
    .filter((row) => row.path && row.variable)
    .slice(0, REST_SAVE_ROWS_MAX)
}

/** Shown in place of a token: its first characters and an ellipsis. */
export function tokenPreview(value: unknown): string | null {
  if (value === null || value === undefined) return null
  const text = typeof value === 'string' ? value : String(value)
  if (text.trim() === '') return null
  return `${text.slice(0, REST_TOKEN_PREVIEW_LENGTH)}…`
}
