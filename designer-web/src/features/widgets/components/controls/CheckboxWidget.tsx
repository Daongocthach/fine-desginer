import { useTranslation } from 'react-i18next'
import { isGradientPaint, paintToCss, useSvgPaint } from '@/common/utils/color-paint.utils'
import { useScreenLocalValues, useWidgetLocalValue } from '@/features/project-code/script-host/screen-local-values'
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

/**
 * A checkbox with a write tag sends its state to the tag. Without one, in runtime and preview, the state
 * is kept on the screen (scripts read it with `ctx.widget(name).value()`); the configured value is the default.
 */
export function CheckboxWidget({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const screenValues = useScreenLocalValues()
  const { localValue, setLocalValue } = useWidgetLocalValue(widget, config.value)
  const checkedColor = text(config.checkedColor ?? config.activeColor, 'var(--hmi-accent)')
  const uncheckedColor = text(config.uncheckedColor ?? config.inactiveColor, 'var(--hmi-neutral)')
  const checkColor = text(config.checkColor ?? config.dotColor, '#ffffff')
  const checkedPaint = useSvgPaint(checkedColor, `cb-on-${widget.id}`)
  const uncheckedPaint = useSvgPaint(uncheckedColor, `cb-off-${widget.id}`)
  const checkPaint = useSvgPaint(checkColor, `cb-mark-${widget.id}`)
  if (optionList(config.options).length > 0) return <CheckboxGroupWidget widget={widget} value={value} />
  const localChoice = !onValueChange && screenValues !== null
  const current = localChoice && localValue !== undefined ? localValue : value
  const checked = isActiveState(current ?? config.value ?? config.state)
  const toggle = onValueChange ? (next: boolean) => void onValueChange(next) : localChoice ? setLocalValue : undefined
  const labelColor = typeof config.labelColor === 'string' ? config.labelColor : undefined
  const isGradLabel = isGradientPaint(labelColor)
  const hasLabel = Boolean(typeof config.label === 'string' ? config.label.trim() : config.label)
  const interactive = toggle
    ? {
        role: 'checkbox',
        'aria-checked': checked,
        'aria-label': controlName(widget, t('designer.palette.items.CHECKBOX')),
        'aria-busy': writePending || undefined,
        ...pressHandlers(() => toggle(!checked)),
      }
    : {}

  return (
    <div
      className={withRuntimeControl(
        `flex h-full w-full items-center justify-start ${hasLabel ? 'gap-2 pr-2' : ''} text-sm text-hmi-text-secondary${disabledClass(config)}`,
        Boolean(toggle),
        writePending,
      )}
      style={{ color: isGradLabel ? undefined : labelColor }}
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
          {(checkedPaint.defs || uncheckedPaint.defs || checkPaint.defs) && (
            <defs>
              {checkedPaint.defs}
              {uncheckedPaint.defs}
              {checkPaint.defs}
            </defs>
          )}
          <rect
            x="6"
            y="6"
            width="88"
            height="88"
            rx="18"
            fill={checked ? checkedPaint.paint : 'currentColor'}
            className={checked ? '' : 'fill-hmi-surface '}
            stroke={checked ? checkedPaint.paint : uncheckedPaint.paint}
            strokeWidth="8"
          />
          {checked ? (
            <path
              d="M26 50 L42 66 L74 34"
              fill="none"
              stroke={checkPaint.paint}
              strokeWidth="11"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
        </svg>
      </div>
      {hasLabel ? (
        <span className="truncate" style={isGradLabel ? paintToCss(labelColor, 'text') : undefined}>
          {text(config.label)}
        </span>
      ) : null}
    </div>
  )
}
