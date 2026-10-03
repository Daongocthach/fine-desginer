/** Window event asking the property panel to focus the template editor of `detail.widgetId`. */
export const FOCUS_TEXT_TEMPLATE_EVENT = 'fine-designer:focus-text-template'

/** Samples of the syntax help menu; only filters the resolver supports (see `textTemplateSampleSyntax`). */
export const TEXT_TEMPLATE_SAMPLE_IDS = ['value', 'fixed', 'bool', 'fallback', 'combined'] as const
export type TextTemplateSampleId = (typeof TEXT_TEMPLATE_SAMPLE_IDS)[number]

/** How long the "Copied" state stays on a copy button. */
export const TEXT_TEMPLATE_COPY_FEEDBACK_MS = 2000
