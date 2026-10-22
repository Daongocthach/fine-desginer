import type { DesignerWidget } from '@/features/widgets/types'
import type { ProjectGlossaryTerm } from '../types'
import { extractTranslatableValues, setValueAtPath } from './project-localization.utils'

/** Same rule as the API (`GLOSSARY_KEY_PATTERN`). */
export const GLOSSARY_KEY_PATTERN = /^[A-Za-z_][\w.-]{0,99}$/
export const GLOSSARY_TEXT_MAX_LENGTH = 500

const TOKEN_PATTERN = /\{t\.([A-Za-z_][\w.-]{0,99})\}/g
const TOKEN_MARKER = '{t.'

/** Text written in a widget to use a glossary term. */
export function glossaryToken(key: string) {
  return `{t.${key}}`
}

export interface GlossaryTokenMatch {
  key: string
  from: number
  to: number
}

/** Every `{t.key}` written in `text`, in order. */
export function findGlossaryTokens(text: string): GlossaryTokenMatch[] {
  if (!text.includes(TOKEN_MARKER)) return []
  return [...text.matchAll(TOKEN_PATTERN)].map((match) => ({
    key: match[1],
    from: match.index,
    to: match.index + match[0].length,
  }))
}

/**
 * Replaces `{t.key}` with the term's text in `locale`, then in the default
 * language, then with the key itself. An unknown key stays as written so the
 * mistake shows up on screen.
 */
export function resolveGlossaryTokens(
  text: string,
  terms: ReadonlyMap<string, Record<string, string>>,
  locale: string,
  defaultLocale: string,
): string {
  if (!text.includes(TOKEN_MARKER)) return text
  return text.replace(TOKEN_PATTERN, (token, key: string) => {
    const texts = terms.get(key)
    if (!texts) return token
    return texts[locale]?.trim() || texts[defaultLocale]?.trim() || key
  })
}

/** Copies of the widgets whose translatable texts have `{t.key}` resolved; other widgets are returned as they are. */
export function applyGlossaryToWidgets(
  widgets: DesignerWidget[],
  glossary: readonly ProjectGlossaryTerm[],
  locale: string,
  defaultLocale: string,
): DesignerWidget[] {
  if (!glossary.length) return widgets
  const terms = new Map(glossary.map((term) => [term.key, term.texts]))
  return widgets.map((widget) => {
    const texts = extractTranslatableValues(widget.config).filter((item) => item.value.includes(TOKEN_MARKER))
    if (!texts.length) return widget
    const config = structuredClone(widget.config)
    for (const item of texts) {
      setValueAtPath(config, item.property, resolveGlossaryTokens(item.value, terms, locale, defaultLocale))
    }
    return { ...widget, config }
  })
}
