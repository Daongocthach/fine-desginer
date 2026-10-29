import { useTranslation } from 'react-i18next'
import { HMI_COLORS } from '../../constants/hmi-colors.constants'
import type { WidgetComponentProps } from '../../types'
import {
  controlName,
  disabledClass,
  optionList,
  pressHandlers,
  withRuntimeControl,
} from '../../utils/control-widgets.utils'
import { isActiveState, widgetText as text } from '../../utils/widget-values.utils'
import { CheckboxGroupWidget } from './CheckboxGroupWidget'

export function CheckboxWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  if (optionList(config.options).length > 0) return <CheckboxGroupWidget widget={widget} value={value} />
  const checked = isActiveState(value ?? config.value ?? config.state)
  const checkedColor = text(config.checkedColor ?? config.activeColor, HMI_COLORS.accent)
  const uncheckedColor = text(config.uncheckedColor ?? config.inactiveColor, HMI_COLORS.neutral)
  const checkColor = text(config.checkColor ?? config.dotColor, '#ffffff')
  const hasLabel = Boolean(typeof config.label === 'string' ? config.label.trim() : config.label)
  const interactive = onValueChange
    ? {
        role: 'checkbox',
        'aria-checked': checked,
        'aria-label': controlName(widget, t('designer.palette.items.CHECKBOX')),
        'aria-busy': writePending || undefined,
        ...pressHandlers(() => void onValueChange(!checked)),
      }
    : {}

  return (
    <div
      className={withRuntimeControl(
        `flex h-full w-full items-center justify-start ${hasLabel ? 'gap-2 px-2' : 'px-2'} text-sm text-hmi-text-secondary${disabledClass(config)}`,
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
        <svg
          viewBox="0 0 100 100"
          className="aspect-square max-h-full max-w-full w-full h-auto select-none pointer-events-none"
          style={{ width: '100%', height: 'auto', maxWidth: '100%', maxHeight: '100%' }}
          aria-hidden="true"
        >
          <rect
            x="6"
            y="6"
            width="88"
            height="88"
            rx="18"
            fill={checked ? checkedColor : 'currentColor'}
            className={checked ? '' : 'fill-hmi-surface '}
            stroke={checked ? checkedColor : uncheckedColor}
            strokeWidth="8"
          />
          {checked ? (
            <path
              d="M26 50 L42 66 L74 34"
              fill="none"
              stroke={checkColor}
              strokeWidth="11"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
        </svg>
      </div>
      {hasLabel ? <span className="truncate">{text(config.label)}</span> : null}
    </div>
  )
}
