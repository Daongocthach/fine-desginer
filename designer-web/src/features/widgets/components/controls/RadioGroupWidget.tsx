import { useTranslation } from 'react-i18next'
import { isGradientPaint, paintToCss } from '@/common/utils/color-paint.utils'
import { cn } from '@/utils/cn'
import { useRadioGroupNavigation } from '../../hooks/useRadioGroupNavigation'
import type { WidgetComponentProps } from '../../types'
import { controlName, disabledClass, optionList, runtimeControlClass } from '../../utils/control-widgets.utils'
import { widgetNumber as number, widgetText as text } from '../../utils/widget-values.utils'
import { RadioDot } from './RadioDot'

export function RadioGroupWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const options = optionList(config.options)
  const selected = String(value ?? config.value ?? options[0]?.value ?? '')
  const vertical = config.orientation === 'vertical'
  const gap = number(config.gap, 16)
  const size = Math.max(10, number(config.boxSize ?? config.size, 16))
  const active = text(config.activeColor ?? config.checkedColor, 'var(--hmi-accent)')
  const inactive = text(config.inactiveColor ?? config.uncheckedColor, 'var(--hmi-neutral)')
  const dotColor = text(config.checkColor ?? config.dotColor, active)
  const { optionRefs, selectedIndex, choose, onKeyDown } = useRadioGroupNavigation(options, selected, onValueChange)
  const labelColor = typeof config.labelColor === 'string' ? config.labelColor : undefined
  const isGradLabel = isGradientPaint(labelColor)

  if (onValueChange) {
    const groupName = controlName(widget, t('designer.palette.items.RADIO'))
    return (
      <div
        role="radiogroup"
        aria-label={groupName}
        aria-busy={writePending || undefined}
        aria-orientation={vertical ? 'vertical' : 'horizontal'}
        className={cn('flex h-full w-full flex-col justify-center', writePending && 'opacity-70')}
      >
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
          {options.map((option, index) => {
            const checked = selected === option.value
            // Roving focus: only the selected option (else the first) is in the tab order.
            const focusable = selectedIndex === -1 ? index === 0 : checked
            return (
              <span
                key={option.value}
                ref={(element) => {
                  optionRefs.current[index] = element
                }}
                role="radio"
                aria-checked={checked}
                tabIndex={focusable ? 0 : -1}
                onClick={() => choose(index)}
                onKeyDown={(event) => onKeyDown(event, index)}
                className={cn('flex items-center gap-1.5 rounded-sm', runtimeControlClass())}
              >
                <RadioDot checked={checked} size={size} active={active} inactive={inactive} dotColor={dotColor} />
                {isGradLabel ? <span style={paintToCss(labelColor, 'text')}>{option.label}</span> : option.label}
              </span>
            )
          })}
        </div>
      </div>
    )
  }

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
        {options.map((option) => (
          <span key={option.value} className="flex items-center gap-1.5">
            <RadioDot
              checked={selected === option.value}
              size={size}
              active={active}
              inactive={inactive}
              dotColor={dotColor}
            />
            {isGradLabel ? <span style={paintToCss(labelColor, 'text')}>{option.label}</span> : option.label}
          </span>
        ))}
      </div>
    </div>
  )
}
