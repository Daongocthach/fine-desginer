import type { TFunction } from 'i18next'

/** Config fields of palette defaults that hold starter text shown on the canvas. */
const DEFAULT_TEXT_FIELDS = [
  'text',
  'label',
  'title',
  'placeholder',
  'textOn',
  'textOff',
  'severity',
  'message',
  'source',
]

/**
 * Translates the starter text of a palette item's default config into the UI language, so a newly
 * inserted widget does not show English placeholder text. Keys are `widgets.defaults.<TYPE>.<field>`
 * and `widgets.defaults.<TYPE>.options.<value>`; fields without a key keep their canonical value.
 */
export function localizeWidgetDefaults(
  type: string,
  config: Record<string, unknown> | undefined,
  t: TFunction,
  /** Palette id of a preset of `type` (e.g. `TAG_TABLE_TAG_LIST`); its keys win over the type's. */
  variant?: string,
): Record<string, unknown> | undefined {
  if (!config) return config
  const prefix = `widgets.defaults.${type.toUpperCase()}`
  const variantPrefix = variant ? `widgets.defaults.${variant.toUpperCase()}` : undefined
  const localized: Record<string, unknown> = { ...config }
  for (const field of DEFAULT_TEXT_FIELDS) {
    const value = config[field]
    if (typeof value !== 'string' || !value) continue
    const fromType = t(`${prefix}.${field}`, { defaultValue: value })
    localized[field] = variantPrefix ? t(`${variantPrefix}.${field}`, { defaultValue: fromType }) : fromType
  }
  if (Array.isArray(config.options)) {
    localized.options = config.options.map((option: unknown) => {
      if (!option || typeof option !== 'object' || Array.isArray(option)) return option
      const record = option as Record<string, unknown>
      return typeof record.label === 'string' && typeof record.value === 'string'
        ? { ...record, label: t(`${prefix}.options.${record.value}`, { defaultValue: record.label }) }
        : option
    })
  }
  return localized
}
