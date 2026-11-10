import type { RestDraft, RestVarValue } from '../types/rest-api.types'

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

/** Variables a draft uses: in its URL, in enabled header values, and in the body when the method sends one. */
export function draftVarNames(draft: RestDraft): string[] {
  const headerValues = draft.headers.filter((row) => row.enabled).map((row) => row.value)
  const body = draft.method === 'GET' ? [] : [draft.body]
  return extractVarNames([draft.url, ...headerValues, ...body])
}

/** Values of a send: every variable of the draft, empty when no test value was typed. */
export function varsForSend(names: readonly string[], values: Record<string, string>): Record<string, RestVarValue> {
  return Object.fromEntries(names.map((name) => [name, Object.hasOwn(values, name) ? values[name] : '']))
}

/** Replaces each variable by a short literal, so a URL with variables can be checked for shape. */
export function withVarPlaceholders(text: string): string {
  return text.replace(VAR_PATTERN, 'var')
}
