import { isGradientPaint, paintToCss } from '@/common/utils/color-paint.utils'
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
  const checkedColor = text(config.checkedColor ?? config.activeColor, 'var(--hmi-accent)')
  const uncheckedColor = text(config.uncheckedColor ?? config.inactiveColor, 'var(--hmi-neutral)')
  const checkColor = text(config.checkColor ?? config.dotColor, '#ffffff')
  const labelColor = typeof config.labelColor === 'string' ? config.labelColor : undefined
  const isGradLabel = isGradientPaint(labelColor)
  const isGradCheck = isGradientPaint(checkColor)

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
          color: isGradLabel ? undefined : labelColor,
        }}
      >
        {options.map((option) => {
          const checked = selectedValues.includes(option.value)
          const boxBorder = checked ? checkedColor : uncheckedColor
          return (
            <span key={option.value} className="flex items-center gap-1.5">
              <span
                className="grid shrink-0 place-items-center rounded border bg-hmi-surface "
                style={{
                  width: size,
                  height: size,
                  fontSize: size * 0.7,
                  background: checked ? checkedColor : undefined,
                  ...(isGradientPaint(boxBorder)
                    ? paintToCss(boxBorder, 'border', {
                        radius: 4,
                        innerBackground: checked ? checkedColor : 'var(--hmi-surface)',
                      })
                    : { borderColor: boxBorder }),
                  color: isGradCheck ? undefined : checkColor,
                }}
              >
                {checked ? (
                  isGradCheck ? (
                    <span style={paintToCss(checkColor, 'text')}>✓</span>
                  ) : (
                    '✓'
                  )
                ) : null}
              </span>
              {isGradLabel ? <span style={paintToCss(labelColor, 'text')}>{option.label}</span> : option.label}
            </span>
          )
        })}
      </div>
    </div>
  )
}
