import type { ProjectLanguage, TranslationField, WidgetTranslation } from '../types'

export type TranslationSort = 'position' | 'field' | 'key' | 'missing'

export const TRANSLATION_SORTS: readonly TranslationSort[] = ['position', 'field', 'key', 'missing']

/** One translatable property of a widget, with its translations by locale. */
export interface TranslationGroup {
  key: string
  widgetId: string
  property: string
  sourceValue: string
  screen: WidgetTranslation['screen']
  widget: WidgetTranslation['widget']
  rows: Map<string, WidgetTranslation>
}

export function toTranslationGroup(field: TranslationField): TranslationGroup {
  return {
    key: field.key,
    widgetId: field.widgetId,
    property: field.property,
    sourceValue: field.sourceValue,
    screen: field.screen,
    widget: field.widget,
    rows: new Map(field.translations.map((translation) => [translation.locale, translation])),
  }
}

/** Key of one editable cell of the translation table. */
export function translationCellKey(widgetId: string, property: string, locale: string) {
  return `${widgetId}\u0000${property}\u0000${locale}`
}

export function filterTranslationGroups(groups: readonly TranslationGroup[], search: string) {
  const needle = search.trim().toLocaleLowerCase()
  if (!needle) return [...groups]
  return groups.filter(
    (group) =>
      group.screen.name.toLocaleLowerCase().includes(needle) ||
      group.widget.name.toLocaleLowerCase().includes(needle) ||
      group.widget.type.toLocaleLowerCase().includes(needle) ||
      group.property.toLocaleLowerCase().includes(needle) ||
      group.sourceValue.toLocaleLowerCase().includes(needle) ||
      [...group.rows.values()].some((row) => row.value.toLocaleLowerCase().includes(needle)),
  )
}

export function compareTranslationGroups(
  left: TranslationGroup,
  right: TranslationGroup,
  sort: TranslationSort,
  languages: readonly ProjectLanguage[],
) {
  if (sort === 'field') return left.widget.name.localeCompare(right.widget.name)
  if (sort === 'key') return left.key.localeCompare(right.key)
  if (sort === 'missing') {
    const targets = languages.filter((language) => !language.isDefault)
    const leftMissing = targets.filter((language) => !left.rows.get(language.locale)?.value.trim()).length
    const rightMissing = targets.filter((language) => !right.rows.get(language.locale)?.value.trim()).length
    if (leftMissing !== rightMissing) return rightMissing - leftMissing
  }
  return `${left.screen.name}\u0000${left.widget.name}\u0000${left.property}`.localeCompare(
    `${right.screen.name}\u0000${right.widget.name}\u0000${right.property}`,
  )
}

/** Last segment of a translatable property path (`items.0.label` → `label`). */
export function translatableProperty(property: string) {
  return property.split('.').at(-1) ?? property
}

/** Translatable properties that have a translated label. */
export const TRANSLATABLE_PROPERTY_LABELS = [
  'text',
  'label',
  'title',
  'placeholder',
  'description',
  'tooltip',
  'unit',
] as const
