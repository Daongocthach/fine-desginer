import { useTranslation } from 'react-i18next'
import { isGradientPaint, paintFallbackColor, paintToCss } from '@/common/utils/color-paint.utils'
import { cn } from '@/utils/cn'
import { RUNTIME_FOCUS_CLASS } from '../../constants/runtime-controls.constants'
import { useControlDraft } from '../../hooks/useControlDraft'
import type { WidgetComponentProps } from '../../types'
import { clampWriteValue } from '../../utils/binding-write.utils'
import { controlName, disabledClass, finiteOrUndefined } from '../../utils/control-widgets.utils'
import { widgetNumber as number, widgetText as text } from '../../utils/widget-values.utils'

export function SliderWidget({ widget, value: boundValue, onValueChange, writePending }: WidgetComponentProps) {
  const { t } = useTranslation()
  const config = widget.config
  const min = number(config.min, 0)
  const max = number(config.max, 100)
  const value = typeof boundValue === 'number' ? boundValue : number(config.value, min)
  const label = text(config.label)
  const hasCustomTextColor = typeof config.textColor === 'string'
  const customTextColor = hasCustomTextColor ? text(config.textColor) : undefined
  const isGradText = isGradientPaint(customTextColor)
  // Native <input type="range"> accentColor only accepts a solid CSS <color>.
  const accentColor = paintFallbackColor(text(config.color, 'var(--hmi-accent)'), 'var(--hmi-accent)')
  // Value while dragging; the ref mirrors it for the release handlers.
  const { draft: drag, draftRef: dragRef, setDraft: setDrag } = useControlDraft<number>()

  if (onValueChange) {
    const step = finiteOrUndefined(config.step)
    const shown = drag ?? value
    // One write per gesture: on release, and only when it differs from the tag value.
    const commit = () => {
      const dragged = dragRef.current
      if (dragged === null) return
      setDrag(null)
      const next = clampWriteValue(config, dragged)
      if (next !== value) void onValueChange(next)
    }
    return (
      <div
        className={cn(
          'flex h-full w-full flex-col justify-center gap-1 px-2 text-xs text-hmi-text-secondary ',
          writePending && 'opacity-70',
        )}
        style={{ color: isGradText ? paintFallbackColor(customTextColor) : customTextColor }}
      >
        {label ? (
          <span className="truncate" style={isGradText ? paintToCss(customTextColor, 'text') : undefined}>
            {label}
          </span>
        ) : null}
        {/* The range takes the free height (up to 44 px) as its touch target; inputs have no ::after. */}
        <div className="flex min-h-0 flex-1 items-center gap-2">
          <span className="font-mono text-3xs">{min}</span>
          <input
            type="range"
            min={min}
            max={max}
            step={step !== undefined && step > 0 ? step : undefined}
            value={shown}
            aria-label={label || controlName(widget, t('designer.palette.items.SLIDER'))}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={shown}
            aria-busy={writePending || undefined}
            onChange={(event) => setDrag(Number(event.target.value))}
            onPointerUp={commit}
            onKeyUp={commit}
            onBlur={commit}
            className={cn('h-full max-h-11 min-h-6 min-w-0 flex-1 cursor-pointer', RUNTIME_FOCUS_CLASS)}
            style={{ accentColor }}
          />
          <span className="font-mono text-3xs">{max}</span>
          <span className="font-mono text-hmi-text font-medium">{shown}</span>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`flex h-full w-full flex-col justify-center gap-1 px-2 text-xs text-hmi-text-secondary${disabledClass(config)}`}
      style={{ color: isGradText ? paintFallbackColor(customTextColor) : customTextColor }}
    >
      {label ? (
        <span className="truncate" style={isGradText ? paintToCss(customTextColor, 'text') : undefined}>
          {label}
        </span>
      ) : null}
      <div className="flex items-center gap-2">
        <span className="font-mono text-3xs">{min}</span>
        <input
          type="range"
          readOnly
          min={min}
          max={max}
          value={value}
          aria-label={label || undefined}
          className="min-w-0 flex-1"
          style={{ accentColor }}
        />
        <span className="font-mono text-3xs">{max}</span>
        <span className="font-mono text-hmi-text font-medium">{value}</span>
      </div>
    </div>
  )
}
