import { useTranslation } from 'react-i18next'
import { HMI_COLORS } from '../../constants/hmi-colors.constants'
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
  const active = text(config.activeColor ?? config.checkedColor, HMI_COLORS.accent)
  const inactive = text(config.inactiveColor ?? config.uncheckedColor, HMI_COLORS.neutral)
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

  return (
    <div
      className={withRuntimeControl(
        `flex h-full w-full items-center justify-start ${hasLabel ? 'gap-2 px-2' : 'px-2'} text-sm text-hmi-text-secondary `,
        Boolean(onValueChange),
        writePending,
      )}
      style={{ color: typeof config.labelColor === 'string' ? config.labelColor : undefined }}
      {...interactive}
    >
      <div
        className="flex items-center justify-center shrink-0 aspect-square max-h-full h-full w-auto"
        style={{ height: '100%', width: 'auto', maxHeight: '100%', maxWidth: '100%' }}
      >
        <RadioDot checked={checked} active={active} inactive={inactive} dotColor={dotColor} />
      </div>
      {hasLabel ? <span className="truncate">{text(config.label)}</span> : null}
    </div>
  )
}
