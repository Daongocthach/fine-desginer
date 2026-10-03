import type { DesignerWidget } from '@/features/widgets/types'
import type { ProjectLanguage, WidgetTranslation } from '../types'

export const TRANSLATABLE_CONFIG_KEYS = new Set([
  'text',
  'label',
  'title',
  'placeholder',
  'description',
  'tooltip',
  'unit',
])

/** Config paths translated although their key is not in `TRANSLATABLE_CONFIG_KEYS` (same list as the API). */
export const TRANSLATABLE_CONFIG_PATHS = new Set(['textTemplate.source'])

function isTranslatablePath(path: string[]): boolean {
  return TRANSLATABLE_CONFIG_PATHS.has(path.join('.'))
}

export interface TranslatableValue {
  property: string
  value: string
}

/** Canonical BCP 47 form of `locale` (e.g. `pt-br` → `pt-BR`), or an empty string when invalid. */
export function normalizeLocale(locale: string): string {
  try {
    return Intl.getCanonicalLocales(locale.trim())[0]
  } catch {
    return ''
  }
}

export function extractTranslatableValues(value: unknown, path: string[] = []): TranslatableValue[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => extractTranslatableValues(item, [...path, String(index)]))
  }
  if (!isRecord(value)) return []

  return Object.entries(value).flatMap(([key, child]) => {
    const childPath = [...path, key]
    if (typeof child === 'string' && (TRANSLATABLE_CONFIG_KEYS.has(key) || isTranslatablePath(childPath))) {
      return [{ property: childPath.join('.'), value: child }]
    }
    return child !== null && typeof child === 'object' ? extractTranslatableValues(child, childPath) : []
  })
}

export function getStringAtPath(value: unknown, property: string): string | undefined {
  let current: unknown = value
  for (const segment of property.split('.')) {
    if (Array.isArray(current)) {
      if (!/^\d+$/.test(segment)) return undefined
      current = current[Number(segment)]
    } else if (isRecord(current)) current = current[segment]
    else return undefined
  }
  return typeof current === 'string' ? current : undefined
}

export function setValueAtPath(value: Record<string, unknown>, property: string, nextValue: string): void {
  const segments = property.split('.')
  let current: unknown = value
  for (const segment of segments.slice(0, -1)) {
    if (Array.isArray(current)) current = current[Number(segment)]
    else if (isRecord(current)) current = current[segment]
    else return
  }
  const last = segments.at(-1)
  if (!last) return
  if (Array.isArray(current)) current[Number(last)] = nextValue
  else if (isRecord(current)) current[last] = nextValue
}

export function prepareWidgetsForLocaleSave(
  widgets: DesignerWidget[],
  baselineWidgets: DesignerWidget[],
  locale: string | undefined,
  defaultLocale: string | undefined,
): DesignerWidget[] {
  if (!locale || locale === defaultLocale) return widgets
  const baselineById = new Map(baselineWidgets.map((widget) => [widget.id, widget]))
  return widgets.map((widget) => {
    const next = cloneWidget(widget)
    const baseline = baselineById.get(widget.id)
    if (!baseline) return next
    const translatableRoots = new Set(extractTranslatableValues(next.config).map((item) => item.property.split('.')[0]))
    for (const root of translatableRoots) {
      if (valuesEqual(next.config[root], baseline.config[root])) delete next.config[root]
    }
    return next
  })
}

export function localizeWidgets(
  widgets: DesignerWidget[],
  translations: WidgetTranslation[],
  locale: string,
  defaultLocale: string,
): DesignerWidget[] {
  if (locale === defaultLocale) return widgets.map(cloneWidget)
  const byWidget = new Map<string, WidgetTranslation[]>()
  for (const row of translations) {
    if (row.locale !== locale) continue
    const current = byWidget.get(row.widgetId) ?? []
    current.push(row)
    byWidget.set(row.widgetId, current)
  }
  return widgets.map((widget) => {
    const next = cloneWidget(widget)
    for (const row of byWidget.get(widget.id) ?? []) setValueAtPath(next.config, row.property, row.value)
    return next
  })
}

export function resolveConfiguredLocale(
  languages: ProjectLanguage[],
  candidates: Array<string | null | undefined>,
): string | undefined {
  const configured = new Map(languages.map((language) => [normalizeLocale(language.locale), language.locale]))
  for (const candidate of candidates) {
    if (!candidate) continue
    const normalized = normalizeLocale(candidate)
    const exact = configured.get(normalized)
    if (exact) return exact
    const base = normalized.split('-')[0]
    const baseMatch = languages.find((language) => normalizeLocale(language.locale).split('-')[0] === base)
    if (baseMatch) return baseMatch.locale
  }
  return languages.find((language) => language.isDefault)?.locale ?? languages[0]?.locale
}

function valuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true
  try {
    return JSON.stringify(left) === JSON.stringify(right)
  } catch {
    return false
  }
}

function cloneWidget(widget: DesignerWidget): DesignerWidget {
  return { ...widget, config: structuredClone(widget.config) }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Name of `locale` in the UI language, falling back to `fallback` when the browser cannot name it. */
export function languageDisplayName(locale: string, uiLocale: string, fallback = locale): string {
  try {
    return new Intl.DisplayNames([uiLocale], { type: 'language' }).of(locale) ?? fallback
  } catch {
    return fallback
  }
}
