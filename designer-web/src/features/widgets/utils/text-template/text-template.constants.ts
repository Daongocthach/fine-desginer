/** Longest template source accepted by the editor and the API. */
export const TEXT_TEMPLATE_MAX_SOURCE_LENGTH = 4000
/** Placeholders past this count are reported and render as the error text. */
export const TEXT_TEMPLATE_MAX_PLACEHOLDERS = 50
/** Stored alias → tag links (used plus kept-for-undo ones). */
export const TEXT_TEMPLATE_MAX_VARIABLES = 50
export const TEXT_TEMPLATE_VERSION = 1
/** Shown for a value that is unavailable without `fallback`, and for invalid placeholders. */
export const TEXT_TEMPLATE_MISSING_TEXT = '--'
export const TEXT_TEMPLATE_ALIAS_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/
export const TEXT_TEMPLATE_ALIAS_MAX_LENGTH = 60
export const TEXT_TEMPLATE_FIXED_MAX = 10
export const TEXT_TEMPLATE_FILTERS = ['fixed', 'bool', 'duration', 'fallback'] as const
