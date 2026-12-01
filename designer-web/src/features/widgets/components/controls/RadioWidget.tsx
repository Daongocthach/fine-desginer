import { useTranslation } from 'react-i18next'
import { isGradientPaint, paintToCss } from '@/common/utils/color-paint.utils'
import type { WidgetComponentProps } from '../../types'
import { controlName, optionList, pressHandlers, withRuntimeControl } from '../../utils/control-widgets.utils'
import { isActiveState, widgetText as text } from '../../utils/widget-values.utils'
import { RadioDot } from './RadioDot'
import { RadioGroupWidget } from './RadioGroupWidget'

export function RadioWidget(props: WidgetComponentProps) {
  const { widget, value, onValueChange, writePending } = props
  const { t } = useTranslation()
  const config = widget.config
  // A radio with options is a radio group (label + value per option).
  if (optionList(config.options).length > 0) return <RadioGroupWidget {...props} />
  const checked = isActiveState(value ?? config.value ?? config.state)
  const active = text(config.activeColor ?? config.checkedColor, 'var(--hmi-accent)')
  const inactive = text(config.inactiveColor ?? config.uncheckedColor, 'var(--hmi-neutral)')
  const dotColor = text(config.checkColor ?? config.dotColor, active)
  const hasLabel = Boolean(typeof config.label === 'string' ? config.label.trim() : config.label)
  // A single radio can only be selected, not cleared, by the user.
  const interactive = onValueChange
    ? {
        role: 'radio',
        'aria-checked': checked,
        'aria-label': controlName(widget, t('designer.palette.items.RADIO')),
        'aria-busy': writePending || undefined,
        ...pressHandlers(() => {
          if (!checked) void onValueChange(true)
        }),
      }
    : {}

  const labelColor = typeof config.labelColor === 'string' ? config.labelColor : undefined
  const isGradLabel = isGradientPaint(labelColor)
  return (
    <div
      className={withRuntimeControl(
        `flex h-full w-full items-center justify-start ${hasLabel ? 'gap-2 pr-2' : ''} text-sm text-hmi-text-secondary `,
        Boolean(onValueChange),
        writePending,
      )}
      style={{ color: isGradLabel ? undefined : labelColor }}
      {...interactive}
    >
      <div
        className="flex items-center justify-center shrink-0 aspect-square max-h-full h-full w-auto"
        style={{ height: '100%', width: 'auto', maxHeight: '100%', maxWidth: '100%' }}
      >
        <RadioDot checked={checked} active={active} inactive={inactive} dotColor={dotColor} />
      </div>
      {hasLabel ? (
        <span className="truncate" style={isGradLabel ? paintToCss(labelColor, 'text') : undefined}>
          {text(config.label)}
        </span>
      ) : null}
    </div>
  )
}
