import type { DesignerWidget } from '@/features/widgets/types'

type Primitive = string | number | boolean

/** Config fields shown at most; widgets with many shared fields stay manageable. */
const MAX_SHARED_FIELDS = 40
const COLOR_PATTERN = /^(#[0-9a-f]{3,8}|rgba?\(|hsla?\(|(?:linear|radial)-gradient\(|transparent$)/i
/** Fields that make no sense to set to one value for many widgets. */
const EXCLUDED_KEYS = new Set([
  'htmlSource',
  'htmlFileName',
  'htmlAssetId',
  'scriptAssetId',
  'scriptFunction',
  'scriptEvent',
  'src',
  'series',
])

export interface SharedField {
  key: string
  kind: 'number' | 'boolean' | 'color' | 'text'
  /** Common value, or undefined when the widgets differ ("mixed"). */
  value: Primitive | undefined
}

/** Config fields present in every widget with the same primitive type. */
export function sharedConfigFields(widgets: readonly DesignerWidget[]): SharedField[] {
  if (widgets.length === 0) return []
  const [first, ...rest] = widgets
  const fields: SharedField[] = []
  for (const [key, value] of Object.entries(first.config)) {
    if (EXCLUDED_KEYS.has(key)) continue
    const type = typeof value
    if (type !== 'string' && type !== 'number' && type !== 'boolean') continue
    if (!rest.every((widget) => typeof widget.config[key] === type)) continue
    const values = widgets.map((widget) => widget.config[key] as Primitive)
    const kind: SharedField['kind'] =
      type === 'number'
        ? 'number'
        : type === 'boolean'
          ? 'boolean'
          : values.every((item) => COLOR_PATTERN.test(String(item).trim()))
            ? 'color'
            : 'text'
    fields.push({ key, kind, value: values.every((item) => item === values[0]) ? values[0] : undefined })
    if (fields.length >= MAX_SHARED_FIELDS) break
  }
  return fields.sort((left, right) => left.key.localeCompare(right.key))
}
