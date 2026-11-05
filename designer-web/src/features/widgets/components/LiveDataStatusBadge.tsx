import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import type { TagValueSnapshot } from '@/features/tags/types'
import { getErrorMessage } from '@/services/api'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

import { STALE_AFTER_MS } from '../constants/live-data.constants'

interface LiveDataStatusBadgeProps {
  /** Keep monitoring stale values without showing the status badge. */
  showBadge?: boolean
  values: TagValueSnapshot
  /** Request error of the last poll. */
  error: unknown
  /** Connections that could not be read in the last poll. */
  partialErrors: ReadonlyArray<{ message: string }>
  fetching: boolean
  /**
   * When the server last confirmed the values (epoch ms, e.g. the query's
   * `dataUpdatedAt`). PLC timestamps cannot tell staleness: a subscription
   * reports a value only when it changes, so an unchanged one keeps its old
   * source timestamp while still being current.
   */
  updatedAt: number
  /** Called whenever the staleness status changes */
  onStaleChange?: (stale: boolean) => void
}

/**
 * Health of the live values: connecting, live, stale, bad quality or interrupted.
 * The badge owns the clock that detects stale values, so only it re-renders every second.
 */
export function LiveDataStatusBadge({
  showBadge = true,
  values,
  error,
  partialErrors,
  fetching,
  updatedAt,
  onStaleChange,
}: LiveDataStatusBadgeProps) {
  const { t } = useTranslation()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [])

  const readings = Object.values(values)
  const hasBadQuality = readings.some((reading) => !reading.quality.toUpperCase().startsWith('GOOD'))
  const hasStaleValues = readings.length > 0 && updatedAt > 0 && now - updatedAt > STALE_AFTER_MS
  const degraded = Boolean(error || partialErrors.length || hasBadQuality || hasStaleValues)

  useEffect(() => {
    onStaleChange?.(hasStaleValues)
  }, [hasStaleValues, onStaleChange])

  const title = error
    ? getErrorMessage(error, t('liveData.interrupted'))
    : partialErrors.length
      ? partialErrors.map((item) => item.message).join('\n')
      : hasBadQuality
        ? t('liveData.badQualityHint')
        : hasStaleValues
          ? t('liveData.staleHint', { seconds: STALE_AFTER_MS / 1000 })
          : undefined
  const label = degraded
    ? hasStaleValues
      ? t('liveData.stale')
      : hasBadQuality
        ? t('liveData.badQuality')
        : t('liveData.interrupted')
    : fetching
      ? t('liveData.connecting')
      : readings.length
        ? t('liveData.live')
        : t('liveData.noData')

  if (!showBadge) return null

  return (
    <SimpleTooltip content={title}>
      <Badge
        variant={degraded ? 'destructive' : fetching || readings.length === 0 ? 'secondary' : 'active'}
        role="status"
      >
        {label}
      </Badge>
    </SimpleTooltip>
  )
}
