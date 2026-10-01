import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import type { TagValueSnapshot } from '@/features/tags/types'
import { getErrorMessage } from '@/services/api'

/** Readings older than this are shown as stale. */
const STALE_AFTER_MS = 5_000

interface LiveDataStatusBadgeProps {
  values: TagValueSnapshot
  /** Request error of the last poll. */
  error: unknown
  /** Connections that could not be read in the last poll. */
  partialErrors: ReadonlyArray<{ message: string }>
  fetching: boolean
}

/**
 * Health of the live values: connecting, live, stale, bad quality or interrupted.
 * The badge owns the clock that detects stale values, so only it re-renders every second.
 */
export function LiveDataStatusBadge({ values, error, partialErrors, fetching }: LiveDataStatusBadgeProps) {
  const { t } = useTranslation()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [])

  const readings = Object.values(values)
  const hasBadQuality = readings.some((reading) => !reading.quality.toUpperCase().startsWith('GOOD'))
  const hasStaleValues = readings.some((reading) => now - Date.parse(reading.timestamp) > STALE_AFTER_MS)
  const degraded = Boolean(error || partialErrors.length || hasBadQuality || hasStaleValues)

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

  return (
    <Badge
      variant={degraded ? 'destructive' : fetching || readings.length === 0 ? 'secondary' : 'active'}
      title={title}
      role="status"
    >
      {label}
    </Badge>
  )
}
