import { HMI_COLORS } from '../../constants/hmi-colors.constants'
import type { WidgetComponentProps } from '../../types'
import { checkedValues, disabledClass, optionList } from '../../utils/control-widgets.utils'
import { widgetNumber as number, widgetText as text } from '../../utils/widget-values.utils'

export function CheckboxGroupWidget({ widget, value }: WidgetComponentProps) {
  const config = widget.config
  const options = optionList(config.options)
  const selectedValues = checkedValues(value, config.value, options[0]?.value)
  const vertical = config.orientation === 'vertical'
  const gap = number(config.gap, 16)
  const size = Math.max(10, number(config.boxSize ?? config.size, 16))
  const checkedColor = text(config.checkedColor ?? config.activeColor, HMI_COLORS.accent)
  const uncheckedColor = text(config.uncheckedColor ?? config.inactiveColor, HMI_COLORS.neutral)
  const checkColor = text(config.checkColor ?? config.dotColor, '#ffffff')

  return (
    <div className={`flex h-full w-full flex-col justify-center${disabledClass(config)}`}>
      {config.label ? (
        <span className="mb-1 text-xs font-medium text-hmi-text-muted ">{text(config.label)}</span>
      ) : null}
      <div
        className={`flex h-full w-full text-sm text-hmi-text-secondary ${
          vertical ? 'flex-col justify-center' : 'flex-wrap items-center'
        }`}
        style={{
          gap: vertical ? gap / 2 : `${gap / 2}px ${gap}px`,
          color: typeof config.labelColor === 'string' ? config.labelColor : undefined,
        }}
      >
        {options.map((option) => {
          const checked = selectedValues.includes(option.value)
          return (
            <span key={option.value} className="flex items-center gap-1.5">
              <span
                className="grid shrink-0 place-items-center rounded border bg-hmi-surface "
                style={{
                  width: size,
                  height: size,
                  fontSize: size * 0.7,
                  borderColor: checked ? checkedColor : uncheckedColor,
                  background: checked ? checkedColor : undefined,
                  color: checkColor,
                }}
              >
                {checked ? '✓' : null}
              </span>
              {option.label}
            </span>
          )
        })}
      </div>
    </div>
  )
}
