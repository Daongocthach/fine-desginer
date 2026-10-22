import { glossaryToken } from '@/features/projects/utils/project-glossary.utils'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import {
  createTextTemplate,
  getTextTemplate,
  TEXT_TEMPLATE_MAX_SOURCE_LENGTH,
} from '@/features/widgets/utils/text-template'
import { editorSourceOf, legacyTextBinding } from './text-template-field.utils'

/** Text keys a glossary term is attached to, first one found wins (see `TRANSLATABLE_CONFIG_KEYS`). */
const ATTACH_KEYS = ['text', 'label', 'title', 'placeholder', 'description', 'tooltip'] as const

export type GlossaryAttachResult = { patch: WidgetConfig } | { reason: 'already' | 'noText' | 'tooLong' }

/**
 * `source` with `{t.key}`: an empty text, or one that is already a text of the
 * term, becomes the token; anything else gets the token appended. `null` when
 * the token is already there.
 */
export function withGlossaryToken(source: string, key: string, texts: Record<string, string>): string | null {
  const token = glossaryToken(key)
  if (source.includes(token)) return null
  const current = source.trim().toLocaleLowerCase()
  if (!current || Object.values(texts).some((text) => text.trim().toLocaleLowerCase() === current)) return token
  return `${source}${/\s$/.test(source) ? '' : ' '}${token}`
}

/** Config patch that attaches the term `key` to the main text of `widget`. */
export function glossaryAttachPatch(
  widget: DesignerWidget,
  key: string,
  texts: Record<string, string>,
): GlossaryAttachResult {
  // A text still fed by a legacy binding keeps its plain `text` until the user converts it.
  if (widget.type.toUpperCase() === 'TEXT' && !(legacyTextBinding(widget) && !getTextTemplate(widget))) {
    const template = getTextTemplate(widget) ?? createTextTemplate(editorSourceOf(widget))
    const source = withGlossaryToken(template.source, key, texts)
    if (source === null) return { reason: 'already' }
    if (source.length > TEXT_TEMPLATE_MAX_SOURCE_LENGTH) return { reason: 'tooLong' }
    return { patch: { textTemplate: { ...template, source } } }
  }
  const property = ATTACH_KEYS.find((name) => typeof widget.config[name] === 'string')
  if (!property) return { reason: 'noText' }
  const text = withGlossaryToken(widget.config[property] as string, key, texts)
  return text === null ? { reason: 'already' } : { patch: { [property]: text } }
}
