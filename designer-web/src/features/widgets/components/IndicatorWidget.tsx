import { useTranslation } from 'react-i18next'
import type { WidgetComponentProps } from '../types'
import { isActiveState } from '../utils/widget-values.utils'

export function IndicatorWidget({ widget, value }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const active = isActiveState(value ?? config.active ?? config.state)
  // A bound (or set) `color` wins over the on/off colors.
  const color =
    typeof config.color === 'string'
      ? config.color
      : active
        ? typeof config.colorOn === 'string'
          ? config.colorOn
          : '#22c55e'
        : typeof config.colorOff === 'string'
          ? config.colorOff
          : '#475569'
  const label = typeof config.label === 'string' ? config.label : t('widgets.fallback.status')
  return (
    <div
      className="flex h-full w-full items-center gap-2 px-2"
      style={{
        color: typeof config.textColor === 'string' ? config.textColor : color,
        fontSize: typeof config.fontSize === 'number' ? config.fontSize : undefined,
      }}
    >
      <span
        className="inline-block rounded-full"
        style={{ width: 14, height: 14, backgroundColor: color, boxShadow: `0 0 10px ${color}` }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  )
}
