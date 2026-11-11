import type { TagValueSnapshot, TagValueState } from '@/features/tags/types'

/** A session variable as the runtime and preview need it. */
export interface SessionVariable {
  id: string
  name: string
  dataType: string
}

/** Value kept by one client for a session variable. */
export interface SessionValue {
  value: unknown
  timestamp: string
}

export type SessionValues = Record<string, SessionValue>

/** Case-insensitive name key, as the server compares variable names. */
export function sessionNameKey(name: string): string {
  return name.normalize('NFKC').trim().toLowerCase()
}

/**
 * Converts a value to the variable type, like the server does (null resets).
 * Throws with a readable message when the value does not fit.
 */
export function coerceSessionValue(dataType: string, value: unknown): unknown {
  if (value === undefined) throw new Error('value is required')
  if (value === null) return null
  switch (dataType) {
    case 'NUMBER': {
      const number =
        typeof value === 'number'
          ? value
          : typeof value === 'string' && value.trim() !== ''
            ? Number(value)
            : Number.NaN
      if (!Number.isFinite(number)) throw new Error('value must be a finite number')
      return number
    }
    case 'BOOLEAN':
      if (typeof value === 'boolean') return value
      if (value === 'true' || value === 1 || value === '1') return true
      if (value === 'false' || value === 0 || value === '0') return false
      throw new Error('value must be a boolean')
    case 'STRING':
      if (typeof value === 'string') return value
      if (typeof value === 'number' || typeof value === 'boolean') return String(value)
      throw new Error('value must be a string')
    case 'JSON':
      return value
    default:
      throw new Error(`unsupported variable type ${dataType}`)
  }
}

/**
 * Value of a session variable before its first write (or after a null write):
 * the empty value of its type, so bound controls and containers agree and no
 * "no reading" warning shows for a variable that has no device behind it.
 */
export function sessionInitialValue(dataType: string): unknown {
  switch (dataType) {
    case 'BOOLEAN':
      return false
    case 'NUMBER':
      return 0
    case 'STRING':
      return ''
    default:
      return null
  }
}

/**
 * Snapshot with the session variables added: each has its client value, or
 * the empty value of its type before its first write. Other tags keep the server readings.
 */
export function mergeSessionValues(
  snapshot: TagValueSnapshot,
  variables: readonly SessionVariable[],
  values: SessionValues,
  now: () => string = () => new Date().toISOString(),
): TagValueSnapshot {
  if (!variables.length) return snapshot
  const merged: TagValueSnapshot = { ...snapshot }
  for (const variable of variables) {
    const entry = values[variable.id]
    const reading: TagValueState = {
      value: entry?.value ?? sessionInitialValue(variable.dataType),
      quality: 'GOOD',
      timestamp: entry?.timestamp ?? now(),
      datasourceId: '',
    }
    merged[variable.id] = reading
  }
  return merged
}
