import type { WidgetConfig } from '@/features/widgets/types'

export interface OptionItem {
  label: string
  value: string
}

/** Options as stored by SELECT / RADIO (`string | number | {label, value}`), normalized. */
export function readOptions(value: unknown): OptionItem[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((option) => {
    if (typeof option === 'string' || typeof option === 'number')
      return [{ label: String(option), value: String(option) }]
    if (!option || typeof option !== 'object') return []
    const record = option as Record<string, unknown>
    const normalized = String(record.value ?? record.label ?? '')
    return [{ label: typeof record.label === 'string' ? record.label : normalized, value: normalized }]
  })
}

export function configString(config: WidgetConfig, key: string, fallback = ''): string {
  const value = config[key]
  return typeof value === 'string' ? value : fallback
}

export function configNumber(config: WidgetConfig, key: string, fallback: number): number {
  const value = config[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function configBoolean(config: WidgetConfig, key: string, fallback: boolean): boolean {
  const value = config[key]
  return typeof value === 'boolean' ? value : fallback
}

/** Main groups of the Design tab, in display order. */
export type DesignGroupKind = 'content' | 'layout' | 'style' | 'effects'

/** Whether the widget frame draws a drop shadow (`config.shadowSize` other than none). */
export function hasShadowEffect(config: WidgetConfig): boolean {
  const value = config.shadowSize
  return typeof value === 'string' && value !== '' && value !== 'none'
}

/** Widget types with a contextual Design tab; other types keep the generic inspector. */
export const CONTEXTUAL_DESIGN_TYPES: ReadonlySet<string> = new Set([
  'PANEL',
  'GROUP',
  'FRAME',
  'CONTAINER',
  'TEXT',
  'ICON',
  'IMAGE',
  'BUTTON',
  'PUSH_BUTTON',
  'SWITCH',
  'NUMERIC_INPUT',
  'TEXT_INPUT',
  'SELECT',
  'RADIO',
  'RADIO_GROUP',
  'CHECKBOX',
  'CHECKBOX_GROUP',
  'PROGRESS_BAR',
  'CHART',
  'REALTIME_TREND',
  'TAG_TABLE',
  'DATA_TABLE',
  'DATETIME',
])
