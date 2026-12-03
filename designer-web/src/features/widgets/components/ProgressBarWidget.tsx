import { paintToCss } from '@/common/utils/color-paint.utils'
import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { formatWidgetNumber, widgetNumber as number, widgetText as text } from '../utils/widget-values.utils'

export function ProgressBarWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const min = number(config.min, 0)
  const max = number(config.max, 100)
  const current = typeof value === 'number' ? value : number(config.value, 0)
  const percentage = Math.max(0, Math.min(100, ((current - min) / Math.max(1, max - min)) * 100))
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomTrack = typeof config.trackColor === 'string'
  const showValue = config.showValue !== false
  const valueText = `${formatWidgetNumber(current, config.decimals)}${text(config.unit, '%')}`
  const barRadius = number(config.barRadius, 999)
  const vertical = config.orientation === 'vertical'

  // The bar is the whole widget, so resizing the widget resizes the bar.
  return (
    <div
      role="progressbar"
      aria-label={widget.name || t('widgets.fallback.progress')}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={current}
      className="relative h-full w-full overflow-hidden bg-hmi-border-subtle"
      style={{ borderRadius: barRadius, background: hasCustomTrack ? text(config.trackColor) : undefined }}
    >
      <div
        className={
          vertical ? 'absolute inset-x-0 bottom-0 transition-[height]' : 'absolute inset-y-0 left-0 transition-[width]'
        }
        style={{
          [vertical ? 'height' : 'width']: `${percentage}%`,
          borderRadius: barRadius,
          ...paintToCss(text(config.color, 'var(--hmi-accent)'), 'background'),
        }}
      />
      {showValue && (
        <strong
          className="absolute inset-0 flex items-center justify-center overflow-hidden font-mono text-xs leading-none text-hmi-text "
          style={hasCustomTextColor ? paintToCss(text(config.textColor), 'text') : undefined}
        >
          {valueText}
        </strong>
      )}
    </div>
  )
}
