import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'

/** Trimmed text that must contain at least `min` characters (default: not empty). */
export function requiredText(max: number, min = 1) {
  return z
    .string()
    .trim()
    .min(min, min <= 1 ? validationMessage('validation.required') : validationMessage('validation.minLength', { min }))
    .max(max, validationMessage('validation.maxLength', { max }))
}

/** Trimmed text that may be empty. */
export function optionalText(max: number) {
  return z.string().trim().max(max, validationMessage('validation.maxLength', { max }))
}

/** Untrimmed secret (passwords keep surrounding spaces, like the server does). */
export function secretText(max: number, min = 1) {
  return z
    .string()
    .min(min, min <= 1 ? validationMessage('validation.required') : validationMessage('validation.minLength', { min }))
    .max(max, validationMessage('validation.maxLength', { max }))
}

/** Whole number within `[min, max]`. */
export function integerInRange(min: number, max: number) {
  return z
    .number(validationMessage('validation.required'))
    .int(validationMessage('validation.integer'))
    .min(min, validationMessage('validation.min', { min }))
    .max(max, validationMessage('validation.max', { max }))
}
