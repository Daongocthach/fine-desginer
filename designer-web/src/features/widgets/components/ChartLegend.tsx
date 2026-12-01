import type { CSSProperties, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { paintFallbackColor, paintToCss } from '@/common/utils/color-paint.utils'
import type { ChartLegendSettings } from '../utils/chart-series.utils'
import { formatWidgetNumber, widgetText as text } from '../utils/widget-values.utils'
import { Button } from '@/common/components/ui/button'
import { cn } from '@/utils/cn'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

export interface ChartLegendItem {
  id: string
  label: string
  color: string
  /** Current value shown after the name (when the legend shows values). */
  value?: ReactNode
  /** Hidden by the viewer (preview / runtime) or switched off in the inspector. */
  hidden?: boolean
}

interface ChartLegendProps {
  items: ChartLegendItem[]
  settings: ChartLegendSettings
  /** Swatch of the items: round (lines, pie) or square (bars). */
  swatch?: 'dot' | 'square'
  /**
   * `toggle` (preview / runtime): clicking an item hides or shows its series.
   * `design` (designer canvas): the canvas handles clicks — select the series
   * in the inspector, double-click to rename it on the canvas.
   */
  mode: 'toggle' | 'design'
  onToggle?: (id: string) => void
  onHover?: (id: string | null) => void
  highlightedId?: string | null
}

const JUSTIFY = { start: 'justify-start', center: 'justify-center', end: 'justify-end' } as const

/**
 * Legend shared by every chart widget. Each item carries
 * `data-chart-legend-item` so the designer canvas can find the series under
 * the pointer (inline rename).
 */
export function ChartLegend({
  items,
  settings,
  swatch = 'dot',
  mode,
  onToggle,
  onHover,
  highlightedId,
}: ChartLegendProps) {
  const { t } = useTranslation()
  const vertical = settings.position === 'left' || settings.position === 'right'
  const style: CSSProperties = {
    fontSize: settings.fontSize,
    color: settings.color ? paintFallbackColor(text(settings.color)) : undefined,
  }

  return (
    <div
      data-chart-legend=""
      role="group"
      aria-label={t('widgets.chart.legend')}
      style={style}
      className={cn(
        'flex min-w-0 shrink-0 font-medium leading-tight',
        vertical
          ? cn('max-w-[45%] flex-col gap-1 overflow-y-auto overflow-x-hidden', {
              'justify-start': settings.align === 'start',
              'justify-center': settings.align === 'center',
              'justify-end': settings.align === 'end',
            })
          : cn('flex-wrap items-center gap-x-3 gap-y-1', JUSTIFY[settings.align]),
      )}
    >
      {settings.showTitle && (
        <SimpleTooltip content={settings.title || t('widgets.chart.legend')}>
          <span
            data-chart-legend-title=""
            className={cn('min-w-0 shrink-0 truncate font-semibold', vertical ? 'w-full px-[0.3em]' : 'max-w-[16em]')}
          >
            {settings.title || t('widgets.chart.legend')}
          </span>
        </SimpleTooltip>
      )}
      {items.map((item) => {
        const content = (
          <>
            <span
              aria-hidden="true"
              className={cn('size-[0.75em] shrink-0', swatch === 'square' ? 'rounded-xs' : 'rounded-full')}
              style={paintToCss(item.color, 'background')}
            />
            <span className={cn('min-w-0 truncate', item.hidden && 'line-through')}>{item.label}</span>
            {settings.showValue && item.value !== undefined && item.value !== null && (
              <span className="shrink-0 font-mono font-semibold tabular-nums text-hmi-text">
                {typeof item.value === 'number' ? formatWidgetNumber(item.value) : item.value}
              </span>
            )}
          </>
        )
        const common = {
          'data-chart-legend-item': item.id,
          onMouseEnter: onHover ? () => onHover(item.id) : undefined,
          onMouseLeave: onHover ? () => onHover(null) : undefined,
          className: cn(
            'flex min-w-0 items-center gap-[0.4em] rounded-sm px-[0.3em] py-[0.15em] transition-[opacity,background-color]',
            vertical ? 'w-full' : 'max-w-[16em]',
            item.hidden && 'opacity-40',
            highlightedId === item.id && 'bg-hmi-surface-muted',
          ),
        }
        if (mode === 'toggle' && onToggle) {
          return (
            <SimpleTooltip key={item.id} content={item.label}>
              <Button
                type="button"
                variant="ghost"
                aria-pressed={!item.hidden}
                aria-label={
                  item.hidden
                    ? t('widgets.chart.showSeries', { name: item.label })
                    : t('widgets.chart.hideSeries', { name: item.label })
                }
                onClick={() => onToggle(item.id)}
                {...common}
                className={cn(
                  common.className,
                  'h-auto cursor-pointer justify-start text-left text-[1em] text-inherit hover:bg-hmi-surface-muted hover:text-inherit active:scale-100',
                )}
              >
                {content}
              </Button>
            </SimpleTooltip>
          )
        }
        return (
          <SimpleTooltip
            key={item.id}
            content={mode === 'design' ? `${item.label} — ${t('widgets.chart.legendDesignHint')}` : item.label}
          >
            <div
              {...common}
              className={cn(
                common.className,
                mode === 'design' && 'hover:outline hover:outline-1 hover:outline-dashed hover:outline-primary/60',
              )}
            >
              {content}
            </div>
          </SimpleTooltip>
        )
      })}
    </div>
  )
}

/** Places the chart body and its legend on the side chosen in `settings.position`. */
export function ChartWithLegend({
  legend,
  settings,
  children,
  className,
}: {
  legend: ReactNode
  settings: ChartLegendSettings
  children: ReactNode
  className?: string
}) {
  if (!settings.visible || !legend)
    return <div className={cn('flex min-h-0 flex-1 flex-col', className)}>{children}</div>
  const { position } = settings
  return (
    <div
      className={cn(
        'flex min-h-0 min-w-0 flex-1',
        position === 'top' && 'flex-col gap-1',
        position === 'bottom' && 'flex-col-reverse gap-1',
        position === 'left' && 'flex-row gap-2',
        position === 'right' && 'flex-row-reverse gap-2',
        className,
      )}
    >
      {legend}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
    </div>
  )
}
