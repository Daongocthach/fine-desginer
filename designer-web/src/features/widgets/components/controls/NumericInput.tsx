import { useTranslation } from 'react-i18next'
import { isGradientPaint, paintFallbackColor, paintToCss } from '@/common/utils/color-paint.utils'
import { cn } from '@/utils/cn'
import { RUNTIME_FOCUS_CLASS, RUNTIME_HIT_TARGET_CLASS } from '../../constants/runtime-controls.constants'
import { useNumericInput } from '../../hooks/useNumericInput'
import type { WidgetComponentProps } from '../../types'
import { controlName, disabledClass, finiteOrUndefined, inputNumber } from '../../utils/control-widgets.utils'
import { basicFontStyle, widgetText as text } from '../../utils/widget-values.utils'
import { NumericKeypad } from '../NumericKeypad'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

export function NumericInput({ widget, value, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const hasCustomBorder = typeof config.borderColor === 'string'
  const hasCustomTextColor = typeof config.textColor === 'string'
  const hasCustomDivider = typeof config.dividerColor === 'string'
  const hasCustomUnit = typeof config.unitColor === 'string'
  const current = typeof value === 'number' ? value : typeof config.value === 'number' ? config.value : undefined
  const numeric = useNumericInput(config, onValueChange)
  const { draft, error, keypad, keypadOpen, discard, submit, openKeypad } = numeric
  const bg = typeof config.background === 'string' ? config.background : undefined
  const radius = typeof config.radius === 'number' ? config.radius : undefined
  const borderPaint = (allowBorder: boolean) => {
    if (!allowBorder || !hasCustomBorder) return {}
    const border = text(config.borderColor)
    return isGradientPaint(border)
      ? paintToCss(border, 'border', { radius: radius ?? 8, innerBackground: bg ?? 'var(--hmi-surface)' })
      : { borderColor: border }
  }
  const dividerStyle = hasCustomDivider ? paintToCss(text(config.dividerColor), 'border') : {}
  const unitStyle = hasCustomUnit ? paintToCss(text(config.unitColor), 'text') : {}
  const textColor = hasCustomTextColor ? paintFallbackColor(text(config.textColor)) : undefined

  if (onValueChange) {
    const name = controlName(widget, t('designer.palette.items.INPUT'))
    return (
      <>
        {/* The label carries the hit target: inputs have no ::after, and a click on the label focuses the input. */}
        <label className={cn('flex h-full w-full', RUNTIME_HIT_TARGET_CLASS, writePending && 'opacity-70')}>
          <span
            className={cn(
              'flex h-full w-full items-center overflow-hidden rounded-lg border border-hmi-border bg-hmi-surface ',
              error && 'border-hmi-bad ',
            )}
            style={{
              background: bg,
              ...borderPaint(!error),
              color: textColor,
              borderRadius: radius,
              ...basicFontStyle(config),
            }}
          >
            <input
              inputMode="decimal"
              aria-label={name}
              aria-invalid={error ? true : undefined}
              aria-busy={writePending || undefined}
              value={draft ?? (current === undefined ? '' : inputNumber(current, config.decimals))}
              placeholder={text(config.placeholder)}
              readOnly={keypad}
              onClick={keypad ? openKeypad : undefined}
              onChange={(event) => numeric.changeDraft(event.target.value)}
              onKeyDown={(event) => {
                if (keypad && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  openKeypad()
                } else if (event.key === 'Enter') {
                  event.preventDefault()
                  submit()
                } else if (event.key === 'Escape') {
                  event.preventDefault()
                  discard()
                }
              }}
              onBlur={discard}
              className={cn(
                'h-full min-w-0 flex-1 bg-transparent px-3 text-right font-mono',
                RUNTIME_FOCUS_CLASS,
                hasCustomTextColor ? '' : 'text-hmi-text ',
              )}
            />
            {error ? (
              <SimpleTooltip content={error}>
                <span role="alert" className="max-w-[60%] truncate px-2 text-2xs text-hmi-bad">
                  {error}
                </span>
              </SimpleTooltip>
            ) : writePending ? (
              <span role="status" className="truncate px-2 text-2xs text-hmi-text-muted">
                {t('widgets.write.pending')}
              </span>
            ) : text(config.unit) ? (
              <span
                className="border-l border-hmi-border-subtle px-2 text-xs text-hmi-text-muted "
                style={{
                  ...dividerStyle,
                  ...unitStyle,
                }}
              >
                {text(config.unit)}
              </span>
            ) : null}
          </span>
        </label>
        {keypadOpen && (
          <NumericKeypad
            open
            title={name}
            initial={current === undefined ? '' : String(current)}
            unit={text(config.unit) || undefined}
            min={finiteOrUndefined(config.min)}
            max={finiteOrUndefined(config.max)}
            error={error}
            onSubmit={numeric.submitKeypad}
            onCancel={numeric.cancelKeypad}
          />
        )}
      </>
    )
  }

  return (
    <div
      className={`flex h-full w-full items-center overflow-hidden rounded-lg border border-hmi-border bg-hmi-surface${disabledClass(config)}`}
      style={{
        background: bg,
        ...borderPaint(true),
        color: textColor,
        borderRadius: radius,
        ...basicFontStyle(config),
      }}
    >
      <input
        readOnly
        value={current === undefined ? '' : inputNumber(current, config.decimals)}
        placeholder={text(config.placeholder)}
        className={`min-w-0 flex-1 bg-transparent px-3 text-right font-mono outline-hidden ${
          hasCustomTextColor ? '' : 'text-hmi-text '
        }`}
      />
      {text(config.unit) ? (
        <span
          className="border-l border-hmi-border-subtle px-2 text-xs text-hmi-text-muted "
          style={{
            ...dividerStyle,
            ...unitStyle,
          }}
        >
          {text(config.unit)}
        </span>
      ) : null}
    </div>
  )
}
