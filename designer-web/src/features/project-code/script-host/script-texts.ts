import { createContext, useContext } from 'react'
import type { ProjectGlossaryTerm } from '@/features/projects/types'
import { resolveGlossaryTokens } from '@/features/projects/utils/project-glossary.utils'

/** Resolves the project Language table tokens (`{t.key}`) of a text in the runtime language. */
export type ScriptTextResolver = (text: string) => string

/**
 * Texts a script sets (`ctx.setText`, `set({ text })`) may use Language table tokens, as widget texts
 * do: `ctx.widget('status').setText('{t.status_stopped}')` shows the term in the runtime language.
 */
export function scriptTextResolver(
  glossary: readonly ProjectGlossaryTerm[],
  locale: string | undefined,
  defaultLocale: string | undefined,
): ScriptTextResolver {
  if (!glossary.length || !locale || !defaultLocale) return (text) => text
  const terms = new Map(glossary.map((term) => [term.key, term.texts]))
  return (text) => resolveGlossaryTokens(text, terms, locale, defaultLocale)
}

const UNCHANGED: ScriptTextResolver = (text) => text

export const ScriptTextResolverContext = createContext<ScriptTextResolver>(UNCHANGED)

/** `text` with its Language table tokens resolved; undefined stays undefined. */
export function useScriptText(text: string | undefined): string | undefined {
  const resolve = useContext(ScriptTextResolverContext)
  return text === undefined ? text : resolve(text)
}
