import type { RestDraft, RestVarValue } from '../types/rest-api.types'
import { sentFormFields } from './rest-api-row.utils'

/** `{{name}}` with a name like `[A-Za-z_][A-Za-z0-9_]*`; spaces inside the braces are allowed. */
const VAR_PATTERN = /\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g

/** Variable names in the texts, unique, in the order they first appear. */
export function extractVarNames(texts: readonly string[]): string[] {
  const names = new Set<string>()
  for (const text of texts) {
    for (const match of text.matchAll(VAR_PATTERN)) {
      const name = match[1]
      if (name) names.add(name)
    }
  }
  return [...names]
}

/**
 * Variables a draft uses: in its URL, in enabled header values, and in what the method sends:
 * the raw body, or the keys and values of the enabled form lines. GET sends none of them.
 */
export function draftVarNames(draft: RestDraft): string[] {
  const headerValues = draft.headers.filter((row) => row.enabled).map((row) => row.value)
  if (draft.method === 'GET') return extractVarNames([draft.url, ...headerValues])
  const body = draft.bodyType === 'raw' ? [draft.body] : []
  const fields =
    draft.bodyType === 'form-data' || draft.bodyType === 'urlencoded' ? sentFormFields(draft.formFields) : []
  const fieldTexts = fields.flatMap((field) => [field.key, field.value])
  return extractVarNames([draft.url, ...headerValues, ...body, ...fieldTexts])
}

/** Values of a send: every variable of the draft, empty when no test value was typed. */
export function varsForSend(names: readonly string[], values: Record<string, string>): Record<string, RestVarValue> {
  return Object.fromEntries(names.map((name) => [name, (Object.hasOwn(values, name) ? values[name] : undefined) ?? '']))
}

/** Replaces each variable by a short literal, so a URL with variables can be checked for shape. */
export function withVarPlaceholders(text: string): string {
  return text.replace(VAR_PATTERN, 'var')
}
