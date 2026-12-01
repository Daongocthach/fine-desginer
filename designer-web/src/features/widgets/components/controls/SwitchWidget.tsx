import { useTranslation } from 'react-i18next'
import { isGradientPaint, paintFallbackColor, paintToCss } from '@/common/utils/color-paint.utils'
import { SWITCH_SIZES } from '../../constants/control-widgets.constants'
import type { WidgetComponentProps } from '../../types'
import { disabledClass, pressHandlers, withRuntimeControl } from '../../utils/control-widgets.utils'
import { isActiveState, widgetText as text } from '../../utils/widget-values.utils'

export function SwitchWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  // A bound value wins over the static value and state.
  const active = isActiveState(value ?? config.value ?? config.state)
  const hasCustomTextColor = typeof config.textColor === 'string'
  const size = SWITCH_SIZES[config.size === 'sm' || config.size === 'lg' ? config.size : 'md']
  const thumb = size.height - 8
  const stateLabel = text(active ? config.textOn : config.textOff)
  const switchName = text(config.label, t('designer.palette.items.SWITCH'))
  const interactive = onValueChange
    ? {
        role: 'switch',
        'aria-checked': active,
        'aria-label': switchName,
        'aria-busy': writePending || undefined,
        ...pressHandlers(() => void onValueChange(!active)),
      }
    : {}

  const customTextColor = hasCustomTextColor ? text(config.textColor) : undefined
  const isGradText = isGradientPaint(customTextColor)
  return (
    <div
      className={withRuntimeControl(
        `flex h-full w-full items-center justify-center gap-2 text-sm text-hmi-text-secondary${disabledClass(config)}`,
        Boolean(onValueChange),
        writePending,
      )}
      style={{ color: isGradText ? paintFallbackColor(customTextColor) : customTextColor }}
      {...interactive}
    >
      <span style={isGradText ? paintToCss(customTextColor, 'text') : undefined}>
        {text(config.label, t('designer.palette.items.SWITCH'))}
      </span>
      <span
        className="relative shrink-0 rounded-full transition-colors"
        style={{
          width: size.width,
          height: size.height,
          background: text(
            active ? config.activeColor : config.inactiveColor,
            active ? 'var(--hmi-ok)' : 'var(--hmi-border)',
          ),
        }}
      >
        <span
          className="absolute top-1 rounded-full shadow-sm transition-all"
          style={{
            width: thumb,
            height: thumb,
            left: active ? size.width - thumb - 4 : 4,
            background: text(config.thumbColor, 'var(--hmi-surface)'),
          }}
        />
      </span>
      {stateLabel ? (
        <span className="text-xs font-medium" style={isGradText ? paintToCss(customTextColor, 'text') : undefined}>
          {stateLabel}
        </span>
      ) : null}
    </div>
  )
}
