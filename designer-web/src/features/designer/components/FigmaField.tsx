import * as React from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { Popover, PopoverAnchor } from '@/common/components/ui/popover'
import { NumberFieldPresets } from './NumberFieldPresets'
import { numberFieldPresets } from '../utils/number-field-presets.utils'

/** Number of decimal places of a finite number (handles `1e-7` notation). */
const decimalsOf = (n: number): number => {
  if (!Number.isFinite(n)) return 0
  const [mantissa, exponent] = String(n).split('e')
  const decimals = (mantissa.split('.')[1]?.length ?? 0) - Number(exponent ?? 0)
  return Math.min(10, Math.max(0, decimals))
}

const roundTo = (val: number, decimals: number): number => {
  const factor = 10 ** decimals
  return Math.round(val * factor) / factor
}

export interface FigmaNumberFieldProps {
  prefix?: React.ReactNode
  value: number | string
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  unit?: string
  label?: string
  ariaLabel?: string
  className?: string
  disabled?: boolean
  placeholder?: string
  presets?: readonly number[]
}

/**
 * Compact Figma-styled numeric input with inline prefix (e.g. X, Y, W, H, ∠, R),
 * quick unit increment/decrement stepper buttons, and decimal precision support.
 */
export const FigmaNumberField = React.forwardRef<HTMLInputElement, FigmaNumberFieldProps>(
  (
    {
      prefix,
      value,
      onChange,
      min = -Infinity,
      max = Infinity,
      step,
      unit,
      label,
      ariaLabel,
      className,
      disabled,
      placeholder,
      presets,
    },
    ref,
  ) => {
    const { t } = useTranslation()
    const [presetsOpen, setPresetsOpen] = React.useState(false)
    const presetsId = React.useId()
    const suggestions = (presets ?? numberFieldPresets(unit, prefix)).filter((item) => item >= min && item <= max)
    const inputRef = React.useRef<HTMLInputElement>(null)
    React.useImperativeHandle(ref, () => inputRef.current as HTMLInputElement)
    // Value when the field got focus, restored by Esc.
    const focusValueRef = React.useRef<number | string>(value)

    const [prevValue, setPrevValue] = React.useState(value)
    const [text, setText] = React.useState<string>(() => String(value ?? 0))
    const isControlled = value !== undefined

    if (isControlled && value !== prevValue) {
      setPrevValue(value)
      setText(String(value ?? 0))
    }

    // Precision follows the step (at least one decimal), so step 0.05 keeps 0.55.
    const precision = Math.max(1, decimalsOf(step ?? 1))

    // Latest text, read by the press-and-hold timer whose callback is created
    // once per press and would otherwise keep the value of the first render.
    const textRef = React.useRef(text)
    React.useEffect(() => {
      textRef.current = text
    }, [text])

    const commit = React.useCallback(
      (val: number, decimals = precision) => {
        const clamped = Math.min(max, Math.max(min, val))
        const rounded = roundTo(clamped, decimals)
        textRef.current = String(rounded)
        setText(String(rounded))
        onChange(rounded)
      },
      [max, min, onChange, precision],
    )

    const nudge = React.useCallback(
      (direction: 1 | -1, multiplier: number) => {
        if (disabled) return
        const current = parseFloat(textRef.current)
        const base = isNaN(current) ? (typeof value === 'number' ? value : 0) : current
        const delta = (step ?? 1) * multiplier
        commit(base + direction * delta, Math.max(precision, decimalsOf(roundTo(delta, 10))))
      },
      [commit, disabled, precision, step, value],
    )

    const handleIncrement = React.useCallback((multiplier = 1) => nudge(1, multiplier), [nudge])
    const handleDecrement = React.useCallback((multiplier = 1) => nudge(-1, multiplier), [nudge])

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (disabled) return
      const mult = e.shiftKey ? 10 : e.altKey || e.ctrlKey ? 0.1 : 1
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        handleIncrement(mult)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        handleDecrement(mult)
      } else if (e.key === 'Enter') {
        e.currentTarget.blur()
      } else if (e.key === 'Escape') {
        setPresetsOpen(false)
        const original = focusValueRef.current
        const num = typeof original === 'number' ? original : parseFloat(String(original))
        textRef.current = String(original ?? 0)
        setText(String(original ?? 0))
        if (!isNaN(num) && num !== value) onChange(num)
        e.currentTarget.blur()
      }
    }

    const timeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
    const intervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)

    const stopTimer = React.useCallback(() => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
      if (intervalRef.current) clearInterval(intervalRef.current)
      timeoutRef.current = null
      intervalRef.current = null
    }, [])

    const startTimer = React.useCallback(
      (action: () => void) => {
        action()
        stopTimer()
        timeoutRef.current = setTimeout(() => {
          intervalRef.current = setInterval(() => {
            action()
          }, 60)
        }, 300)
      },
      [stopTimer],
    )

    React.useEffect(() => {
      return () => stopTimer()
    }, [stopTimer])

    // Dragging the prefix left/right changes the value (Figma-like scrubbing):
    // one step per 2 px, Shift ×10, Alt ×0.1.
    const scrubRef = React.useRef<{ x: number; start: number; moved: boolean } | null>(null)
    const startScrub = (event: React.PointerEvent<HTMLSpanElement>) => {
      if (disabled || event.button !== 0) return
      event.preventDefault()
      const current = parseFloat(textRef.current)
      scrubRef.current = {
        x: event.clientX,
        start: isNaN(current) ? (typeof value === 'number' ? value : 0) : current,
        moved: false,
      }
      event.currentTarget.setPointerCapture?.(event.pointerId)
    }
    const moveScrub = (event: React.PointerEvent<HTMLSpanElement>) => {
      const scrub = scrubRef.current
      if (!scrub) return
      const dx = event.clientX - scrub.x
      if (!scrub.moved && Math.abs(dx) < 2) return
      scrub.moved = true
      const mult = event.shiftKey ? 10 : event.altKey ? 0.1 : 1
      const delta = Math.round(dx / 2) * (step ?? 1) * mult
      commit(scrub.start + delta, Math.max(precision, decimalsOf(roundTo((step ?? 1) * mult, 10))))
    }
    const endScrub = (event: React.PointerEvent<HTMLSpanElement>) => {
      const scrub = scrubRef.current
      scrubRef.current = null
      event.currentTarget.releasePointerCapture?.(event.pointerId)
      // A click without dragging focuses the field instead.
      if (scrub && !scrub.moved) inputRef.current?.focus()
    }

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value
      setText(val)
      const num = parseFloat(val)
      if (!isNaN(num)) {
        const clamped = Math.min(max, Math.max(min, num))
        onChange(roundTo(clamped, precision))
      }
    }

    const handleBlur = () => {
      const num = parseFloat(text)
      if (isNaN(num)) {
        setText(String(value ?? 0))
      } else {
        commit(num)
      }
    }

    const numericValue = typeof value === 'number' ? value : parseFloat(String(value ?? 0)) || 0
    const canIncrement = !disabled && numericValue < max
    const canDecrement = !disabled && numericValue > min
    const fieldLabel = ariaLabel || label || (typeof prefix === 'string' ? prefix : undefined)

    return (
      <Popover open={presetsOpen && !disabled} onOpenChange={setPresetsOpen}>
        <PopoverAnchor asChild>
          <div
            className={cn(
              'group relative flex h-8.5 w-full items-center overflow-hidden rounded-lg border border-input/80 bg-field/70 pl-2.5 pr-0 text-xs transition-colors',
              'hover:border-input focus-within:border-primary focus-within:bg-field',
              disabled && 'cursor-not-allowed opacity-50 hover:border-input/80 hover:bg-field/70',
              className,
            )}
          >
            {prefix && (
              <SimpleTooltip content={disabled ? undefined : t('designer.inspector.fields.scrubHint')}>
                <span
                  aria-hidden="true"
                  onPointerDown={startScrub}
                  onPointerMove={moveScrub}
                  onPointerUp={endScrub}
                  onPointerCancel={endScrub}
                  className={cn(
                    'mr-1.5 flex h-full shrink-0 touch-none select-none items-center font-mono text-2xs font-semibold text-muted-foreground',
                    !disabled && 'cursor-ew-resize hover:text-foreground',
                  )}
                >
                  {prefix}
                </span>
              </SimpleTooltip>
            )}
            <input
              ref={inputRef}
              type="number"
              aria-label={fieldLabel}
              disabled={disabled}
              min={min}
              max={max}
              step={step ?? 0.1}
              value={isControlled ? text : undefined}
              defaultValue={!isControlled ? value : undefined}
              onChange={handleChange}
              aria-controls={presetsOpen ? presetsId : undefined}
              aria-haspopup="listbox"
              onClick={() => setPresetsOpen(suggestions.length > 0)}
              onFocus={() => {
                focusValueRef.current = value
                setPresetsOpen(suggestions.length > 0)
              }}
              onBlur={handleBlur}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              className="h-full w-full min-w-0 bg-transparent font-mono text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            {unit && (
              <span className="mr-1 shrink-0 select-none font-mono text-3xs text-muted-foreground/70">{unit}</span>
            )}
            <div className="flex h-full w-5 shrink-0 flex-col border-l border-input/70">
              <Button
                type="button"
                variant="ghost"
                size={null}
                disabled={!canIncrement}
                onMouseDown={(e) => {
                  if (e.button !== 0) return
                  e.preventDefault()
                  const mult = e.shiftKey ? 10 : e.altKey || e.ctrlKey ? 0.1 : 1
                  startTimer(() => handleIncrement(mult))
                }}
                onClick={(event) => {
                  if (event.detail === 0) handleIncrement()
                }}
                onMouseUp={stopTimer}
                onMouseLeave={stopTimer}
                className="h-auto flex-1 rounded-none p-0 text-muted-foreground/70 active:scale-100 transition-colors hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
                aria-label={t('designer.inspector.fields.increase')}
              >
                <ChevronUp size={10} strokeWidth={2.5} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size={null}
                disabled={!canDecrement}
                onMouseDown={(e) => {
                  if (e.button !== 0) return
                  e.preventDefault()
                  const mult = e.shiftKey ? 10 : e.altKey || e.ctrlKey ? 0.1 : 1
                  startTimer(() => handleDecrement(mult))
                }}
                onClick={(event) => {
                  if (event.detail === 0) handleDecrement()
                }}
                onMouseUp={stopTimer}
                onMouseLeave={stopTimer}
                className="h-auto flex-1 rounded-none border-t p-0 active:scale-100 border-input/70 text-muted-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
                aria-label={t('designer.inspector.fields.decrease')}
              >
                <ChevronDown size={10} strokeWidth={2.5} />
              </Button>
            </div>
          </div>
        </PopoverAnchor>
        <NumberFieldPresets
          id={presetsId}
          label={fieldLabel ?? ''}
          values={suggestions}
          value={numericValue}
          unit={unit}
          onSelect={(next) => {
            commit(next)
            setPresetsOpen(false)
          }}
        />
      </Popover>
    )
  },
)
FigmaNumberField.displayName = 'FigmaNumberField'

export interface FigmaIconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
}

/**
 * Compact Figma-styled icon button for alignment, rotate, flip, and constraints.
 */
export const FigmaIconButton = React.forwardRef<HTMLButtonElement, FigmaIconButtonProps>(
  ({ className, active, disabled, children, title, ...props }, ref) => {
    // `title` becomes a tooltip (and the accessible name when none is given).
    const button = (
      <Button
        ref={ref}
        type="button"
        variant="ghost"
        size="icon-xs"
        disabled={disabled}
        className={cn(
          'shrink-0 text-muted-foreground transition-all',
          'hover:bg-accent/80 hover:text-foreground active:scale-95 disabled:pointer-events-none disabled:opacity-30',
          active && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary font-semibold',
          className,
        )}
        aria-label={props['aria-label'] ?? title}
        {...props}
      >
        {children}
      </Button>
    )
    return <SimpleTooltip content={title}>{button}</SimpleTooltip>
  },
)
FigmaIconButton.displayName = 'FigmaIconButton'

export { FigmaColorPill, type FigmaColorPillProps } from './FigmaColorPill'
