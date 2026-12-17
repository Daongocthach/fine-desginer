/** Window event asking the property panel to focus the template editor of `detail.widgetId`. */
export const FOCUS_TEXT_TEMPLATE_EVENT = 'fine-design:focus-text-template'

/** Samples of the syntax help menu; only filters the resolver supports (see `textTemplateSampleSyntax`). */
export const TEXT_TEMPLATE_SAMPLE_IDS = ['value', 'fixed', 'bool', 'duration', 'fallback', 'combined'] as const
export type TextTemplateSampleId = (typeof TEXT_TEMPLATE_SAMPLE_IDS)[number]

/** How long the "Copied" state stays on a copy button. */
export const TEXT_TEMPLATE_COPY_FEEDBACK_MS = 2000

/** Window event asking the designer to open the project glossary at the term `detail.key`. */
export const OPEN_GLOSSARY_TERM_EVENT = 'fine-design:open-glossary-term'

/**
 * Cancelable window event asking the template editor of `detail.widgetId` to
 * insert `{t.key}` at its caret. The editor calls `preventDefault()` when it did.
 */
export const INSERT_GLOSSARY_TOKEN_EVENT = 'fine-design:insert-glossary-token'

export interface GlossaryTokenRequest {
  widgetId: string
  key: string
  /** Texts of the term per locale. */
  texts: Record<string, string>
}
