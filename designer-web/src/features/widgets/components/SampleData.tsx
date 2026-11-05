import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { cn } from '@/utils/cn'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

/** Marks widget content that is made-up sample data (designer only). */
export function SampleDataBadge({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <Badge
      variant="warning"
      size="sm"
      className={cn('pointer-events-none shrink-0', className ?? 'absolute right-1 top-1 z-10')}
    >
      {t('widgets.sampleData')}
    </Badge>
  )
}

/** Runtime state of a widget that has no real data yet; replaces sample data. */
export function ChartNoData({ message }: { message?: string }) {
  const { t } = useTranslation()
  return (
    <div
      role="status"
      className="flex h-full w-full items-center justify-center rounded p-2 text-center text-xs text-hmi-text-muted "
    >
      {message ?? t('widgets.noData')}
    </div>
  )
}

/** Small dot indicator for inline sample numbers and badges. */
export function SampleValueMarker({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <SimpleTooltip content={t('widgets.sampleData')}>
      <span
        className={cn('inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-hmi-warn', className)}
        aria-label={t('widgets.sampleData')}
      />
    </SimpleTooltip>
  )
}
