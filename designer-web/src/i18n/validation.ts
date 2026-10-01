import type { TFunction } from 'i18next'

type MessageParams = Record<string, string | number>

const PARAM_SEPARATOR = '|'

/**
 * Validation schemas store translation keys, not rendered text. Parameters are
 * encoded next to the key so the message follows the current UI language when
 * it is displayed: `validationMessage('validation.maxLength', { max: 150 })`.
 */
export function validationMessage(key: string, params?: MessageParams): string {
  return params ? `${key}${PARAM_SEPARATOR}${JSON.stringify(params)}` : key
}

/** Translates a message produced by `validationMessage`; any other text (e.g. from the server) is returned as-is. */
export function translateValidationMessage(t: TFunction, message: string | undefined): string | undefined {
  if (!message) return undefined
  const separator = message.indexOf(PARAM_SEPARATOR)
  const key = separator === -1 ? message : message.slice(0, separator)
  if (!/^[a-zA-Z][\w-]*(\.[\w-]+)+$/.test(key)) return message
  if (separator === -1) return t(key)
  try {
    return t(key, JSON.parse(message.slice(separator + 1)) as MessageParams)
  } catch {
    return t(key)
  }
}
