import type { TFunction } from 'i18next'
import type { TagValueSnapshot } from '@/features/tags/types'
import type { DesignerWidget, WidgetConfig } from '../types'

export type TagQualityClass = 'good' | 'uncertain' | 'bad'
export type WidgetDataState = 'unbound' | 'pending' | 'bad' | 'uncertain' | 'good'

export function classifyQuality(quality: unknown): TagQualityClass {
  if (typeof quality !== 'string' || !quality.trim()) return 'bad'
  const upper = quality.trim().toUpperCase()
  if (upper.startsWith('GOOD')) return 'good'
  if (upper.startsWith('UNCERTAIN')) return 'uncertain'
  return 'bad'
}

export function isStrictData(config: WidgetConfig): boolean {
  return config.strictData === true
}

export function bindingDataState(
  widget: DesignerWidget,
  property: string,
  snapshot?: TagValueSnapshot,
): WidgetDataState {
  const binding = (widget.bindings ?? []).find(
    (b) => b.property === property && b.bindingType !== 'WRITE' && Boolean(b.tagId),
  )
  if (!binding || !binding.tagId) return 'unbound'
  if (!snapshot || !(binding.tagId in snapshot)) return 'pending'
  const reading = snapshot[binding.tagId]
  if (!reading) return 'pending'
  const qualityClass = classifyQuality(reading.quality)
  if (qualityClass === 'bad') return 'bad'
  if (qualityClass === 'uncertain') return 'uncertain'
  return 'good'
}

export function firstBoundProperty(widget: DesignerWidget, candidates: readonly string[]): string | undefined {
  for (const property of candidates) {
    const bound = (widget.bindings ?? []).some(
      (b) => b.property === property && b.bindingType !== 'WRITE' && Boolean(b.tagId),
    )
    if (bound) return property
  }
  return undefined
}

export function formatLocaleNumber(value: number, decimals: number, locale = 'vi'): string {
  if (!Number.isFinite(value)) return '—'
  const clampedDecimals = Math.max(0, Math.min(6, Math.floor(decimals)))
  try {
    return new Intl.NumberFormat(locale, {
      minimumFractionDigits: clampedDecimals,
      maximumFractionDigits: clampedDecimals,
    }).format(value)
  } catch {
    return value.toFixed(clampedDecimals)
  }
}

export function formatDurationSeconds(seconds: number, t?: TFunction): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '—'
  const total = Math.floor(seconds)
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60

  const dUnit = t ? t('widgets.duration.days', 'd') : 'd'
  const hUnit = t ? t('widgets.duration.hours', 'h') : 'h'
  const mUnit = t ? t('widgets.duration.minutes', 'm') : 'm'
  const sUnit = t ? t('widgets.duration.seconds', 's') : 's'

  if (days > 0) {
    return `${days}${dUnit} ${hours}${hUnit}`
  }
  if (hours > 0) {
    return `${hours}${hUnit} ${minutes}${mUnit}`
  }
  if (minutes > 0) {
    return `${minutes}${mUnit} ${secs}${sUnit}`
  }
  return `${secs}${sUnit}`
}
