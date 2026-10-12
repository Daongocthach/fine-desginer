import { HMI_COLORS } from '../constants/hmi-colors.constants'
import type { WidgetComponentProps } from '../types'
import { formatWidgetNumber } from '../utils/widget-values.utils'

export function GaugeWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const min = typeof config.min === 'number' ? config.min : 0
  const max = typeof config.max === 'number' ? config.max : 100
  const raw = typeof value === 'number' ? value : typeof config.value === 'number' ? config.value : min
  const current = Math.min(max, Math.max(min, raw))
  const percent = max === min ? 0 : ((current - min) / (max - min)) * 100
  const unit = typeof config.unit === 'string' ? config.unit : ''
  const textColor =
    typeof config.textColor === 'string' && config.textColor !== '#e2e8f0' ? config.textColor : undefined
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs text-hmi-text "
      style={{ color: textColor }}
    >
      <div
        className="relative h-2 w-4/5 overflow-hidden rounded-full bg-slate-200 "
        style={{ background: typeof config.trackColor === 'string' ? config.trackColor : undefined }}
      >
        <div
          className="h-full rounded-full transition-[width]"
          style={{
            width: `${percent}%`,
            background: typeof config.color === 'string' ? config.color : HMI_COLORS.accent,
          }}
        />
      </div>
      <span className="font-mono font-medium">
        {formatWidgetNumber(current, config.decimals)}
        {unit}
      </span>
    </div>
  )
}
