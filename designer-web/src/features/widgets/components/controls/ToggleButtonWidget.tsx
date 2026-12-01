import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { isGradientPaint, paintToCss } from '@/common/utils/color-paint.utils'
import type { WidgetComponentProps } from '../../types'
import { disabledClass, withRuntimeControl } from '../../utils/control-widgets.utils'
import { isActiveState, widgetText as text } from '../../utils/widget-values.utils'

export function ToggleButtonWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const active = isActiveState(value ?? config.value ?? config.state)
  const hasCustomBg = typeof (active ? config.activeBackground : config.background) === 'string'
  const hasCustomTextColor = typeof (active ? config.activeTextColor : config.textColor) === 'string'
  const hasCustomBorder = typeof config.borderColor === 'string'
  // A native button: click, Space and Enter all arrive as a click.
  const interactive = onValueChange
    ? {
        'aria-pressed': active,
        // Named by its label when set, else by the visible on/off text.
        'aria-label': text(config.label) || undefined,
        'aria-busy': writePending || undefined,
        onClick: () => void onValueChange(!active),
      }
    : {}

  const customBg = hasCustomBg ? text(active ? config.activeBackground : config.background) : undefined
  const customTextColor = hasCustomTextColor ? text(active ? config.activeTextColor : config.textColor) : undefined
  const isGradText = isGradientPaint(customTextColor)
  const customBorder = hasCustomBorder ? text(config.borderColor) : undefined
  const borderStyle =
    customBorder && isGradientPaint(customBorder)
      ? paintToCss(customBorder, 'border', {
          radius: 8,
          innerBackground: customBg ?? (active ? 'var(--hmi-ok)' : 'var(--hmi-surface)'),
        })
      : { borderColor: customBorder }
  const buttonText = active ? text(config.textOn, t('widgets.states.on')) : text(config.textOff, t('widgets.states.off'))

  return (
    <Button
      type="button"
      variant="ghost"
      {...interactive}
      className={withRuntimeControl(
        `flex h-full w-full items-center justify-center rounded-lg border px-3 py-0 text-sm font-semibold transition-colors active:scale-100${disabledClass(config)} ${
          active
            ? 'bg-hmi-ok border-hmi-ok text-hmi-surface hover:bg-hmi-ok hover:text-hmi-surface'
            : 'bg-hmi-surface border-hmi-border text-hmi-text-secondary hover:bg-hmi-surface hover:text-hmi-text-secondary'
        }`,
        Boolean(onValueChange),
        writePending,
      )}
      style={{
        background: customBg,
        color: isGradText ? undefined : customTextColor,
        ...borderStyle,
      }}
    >
      {isGradText ? <span style={paintToCss(customTextColor, 'text')}>{buttonText}</span> : buttonText}
    </Button>
  )
}
