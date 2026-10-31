import { liveValueJson } from '@/features/tags/utils/tag-values.utils'
import { VARIABLE_DATA_TYPES, type VariableDataType } from '../types'

/** A letter or _, then letters, digits, _ or . (same rule as the server). */
export const VARIABLE_NAME_PATTERN = /^[\p{L}_][\p{L}\p{N}_.]*$/u
export const VARIABLE_NAME_MAX_LENGTH = 150

export function isVariableDataType(value: unknown): value is VariableDataType {
  return typeof value === 'string' && (VARIABLE_DATA_TYPES as readonly string[]).includes(value)
}

/** Error key of a variable name, or null when it is valid. */
export function variableNameError(name: string): 'required' | 'tooLong' | 'invalid' | null {
  const trimmed = name.trim()
  if (!trimmed) return 'required'
  if (trimmed.length > VARIABLE_NAME_MAX_LENGTH) return 'tooLong'
  return VARIABLE_NAME_PATTERN.test(trimmed) ? null : 'invalid'
}

/**
 * Short one-line text of a value for lists: null, numbers (at most 2 decimals,
 * also inside arrays and objects), text or compact JSON.
 */
export function formatVariableValue(value: unknown, maxLength = 80): string {
  if (value === undefined || value === null) return 'null'
  let text: string
  if (typeof value === 'string') text = JSON.stringify(value)
  else {
    try {
      text = liveValueJson(value) ?? String(value)
    } catch {
      text = String(value)
    }
  }
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text
}
