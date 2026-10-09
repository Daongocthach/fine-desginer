import type { WidgetConfig } from '../types'
import { cn } from '@/utils/cn'

const DEFAULT_STATUS_TEXT = 'LIVE'

interface ChartStatusBadgeProps {
  config: WidgetConfig
  /** Live data is flowing, or the designer is previewing sample data. */
  active: boolean
  className?: string
}

/**
 * Live status dot overlaid on chart widgets.
 * Hidden via `config.showStatus = false`; label customised via `config.statusText`.
 */
export function ChartStatusBadge({ config, active, className }: ChartStatusBadgeProps) {
  if (!active || config.showStatus === false) return null
  const label = typeof config.statusText === 'string' ? config.statusText.trim() : DEFAULT_STATUS_TEXT

  return (
    <span
      className={cn(
        'pointer-events-none absolute right-1 top-1 z-10 flex items-center gap-1 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400',
        className,
      )}
    >
      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500 animate-pulse" />
      {label}
    </span>
  )
}
