import type { TFunction } from 'i18next'
import type { WidgetBinding, WidgetConfig } from '@/features/widgets/types'

const RANGE_KEYS = ['scale', 'offset', 'min', 'max', 'multiplier'] as const

/** Transform of a binding (older bindings keep it in `config`). */
export function bindingTransformOf(binding: WidgetBinding): WidgetConfig {
  return (binding.transform ?? binding.config ?? {}) as WidgetConfig
}

/**
 * One line telling what a binding does to the tag value before showing it,
 * e.g. "3 điều kiện · 1 số lẻ · … °C". Empty when the value is shown as read.
 */
export function bindingTransformSummary(t: TFunction, transform: WidgetConfig): string {
  const parts: string[] = []
  if (typeof transform.formula === 'string' && transform.formula.trim()) parts.push(t('designer.binding.summary.formula'))
  if (RANGE_KEYS.some((key) => transform[key] !== undefined && transform[key] !== null && transform[key] !== ''))
    parts.push(t('designer.binding.summary.range'))
  if (Array.isArray(transform.rules) && transform.rules.length > 0)
    parts.push(t('designer.binding.summary.rules', { count: transform.rules.length }))
  if (typeof transform.decimals === 'number') parts.push(t('designer.binding.summary.decimals', { count: transform.decimals }))
  if (typeof transform.format === 'string' && transform.format.trim())
    parts.push(transform.format.replaceAll('{value}', '…').trim())
  if (transform.invert === true) parts.push(t('designer.binding.summary.invert'))
  return parts.join(' · ')
}

/** Short text of a live tag value for the binding row. */
export function formatLiveValue(value: unknown): string {
  if (value === undefined || value === null) return '—'
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)))
  if (typeof value === 'string') return value.length > 12 ? `${value.slice(0, 11)}…` : value
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return '{…}'
}
