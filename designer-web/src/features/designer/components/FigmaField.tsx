import * as React from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'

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
    },
    ref,
  ) => {
    const { t } = useTranslation()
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
      <div
        className={cn(
          'group relative flex h-8.5 w-full items-center overflow-hidden rounded-lg border border-input/80 bg-field/70 pl-2.5 pr-0 text-xs transition-colors',
          'hover:border-input focus-within:border-primary focus-within:bg-field',
          disabled && 'cursor-not-allowed opacity-50 hover:border-input/80 hover:bg-field/70',
          className,
        )}
      >
        {prefix && (
          <span className="mr-1.5 shrink-0 select-none font-mono text-[11px] font-semibold text-muted-foreground">
            {prefix}
          </span>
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
          onFocus={() => {
            focusValueRef.current = value
          }}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="h-full w-full min-w-0 bg-transparent font-mono text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        {unit && (
          <span className="mr-1 shrink-0 select-none font-mono text-[10px] text-muted-foreground/70">{unit}</span>
        )}
        <div className="flex h-full w-4.5 shrink-0 flex-col border-l border-input/70">
          <button
            type="button"
            tabIndex={-1}
            disabled={!canIncrement}
            onMouseDown={(e) => {
              if (e.button !== 0) return
              e.preventDefault()
              const mult = e.shiftKey ? 10 : e.altKey || e.ctrlKey ? 0.1 : 1
              startTimer(() => handleIncrement(mult))
            }}
            onMouseUp={stopTimer}
            onMouseLeave={stopTimer}
            className="flex flex-1 items-center justify-center text-muted-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
            aria-label={t('designer.inspector.fields.increase')}
          >
            <ChevronUp size={10} strokeWidth={2.5} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            disabled={!canDecrement}
            onMouseDown={(e) => {
              if (e.button !== 0) return
              e.preventDefault()
              const mult = e.shiftKey ? 10 : e.altKey || e.ctrlKey ? 0.1 : 1
              startTimer(() => handleDecrement(mult))
            }}
            onMouseUp={stopTimer}
            onMouseLeave={stopTimer}
            className="flex flex-1 items-center justify-center border-t border-input/70 text-muted-foreground/70 transition-colors hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-muted-foreground"
            aria-label={t('designer.inspector.fields.decrease')}
          >
            <ChevronDown size={10} strokeWidth={2.5} />
          </button>
        </div>
      </div>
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
  ({ className, active, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        type="button"
        disabled={disabled}
        className={cn(
          'flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-all',
          'hover:bg-muted/80 hover:text-foreground active:scale-95 disabled:pointer-events-none disabled:opacity-30',
          active && 'bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary font-semibold',
          className,
        )}
        {...props}
      >
        {children}
      </button>
    )
  },
)
FigmaIconButton.displayName = 'FigmaIconButton'

function toHex6(color?: string): string {
  if (!color) return '000000'
  let str = color.trim().replace(/^#/, '')
  if (str.length === 3) {
    str = str
      .split('')
      .map((c) => c + c)
      .join('')
  }
  if (/^[0-9a-fA-F]{6}$/.test(str)) {
    return str.toUpperCase()
  }
  return '000000'
}

export interface FigmaColorPillProps {
  color: string
  opacity?: number
  hidden?: boolean
  ariaLabel?: string
  onChangeColor: (color: string) => void
  onChangeOpacity?: (opacity: number) => void
  onToggleHidden?: () => void
  onRemove?: () => void
  className?: string
}

/**
 * Figma-styled color row with clickable swatch, uppercase hex code, divider,
 * opacity percentage, and optional eye and minus action buttons.
 */
export function FigmaColorPill({
  color,
  opacity = 1,
  hidden = false,
  ariaLabel,
  onChangeColor,
  onChangeOpacity,
  onToggleHidden,
  onRemove,
  className,
}: FigmaColorPillProps) {
  const colorInputRef = React.useRef<HTMLInputElement>(null)
  const hexValue = toHex6(color)
  const [prevColor, setPrevColor] = React.useState(color)
  const [inputText, setInputText] = React.useState<string>(hexValue)
  if (color !== prevColor) {
    setPrevColor(color)
    setInputText(hexValue)
  }

  const opacityPct = Math.round(Math.max(0, Math.min(1, opacity)) * 100)
  const [prevOpacityPct, setPrevOpacityPct] = React.useState(opacityPct)
  const [opacityText, setOpacityText] = React.useState<string>(String(opacityPct))
  if (opacityPct !== prevOpacityPct) {
    setPrevOpacityPct(opacityPct)
    setOpacityText(String(opacityPct))
  }

  const handleHexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^0-9a-fA-F]/g, '').slice(0, 6)
    setInputText(raw)
    if (raw.length === 6 || raw.length === 3) {
      onChangeColor('#' + raw)
    }
  }

  const handleHexBlur = () => {
    const validHex = toHex6(inputText)
    setInputText(validHex)
    onChangeColor('#' + validHex)
  }

  const handleOpacityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/[^0-9]/g, '').slice(0, 3)
    setOpacityText(val)
    const num = Number(val)
    if (!Number.isNaN(num) && onChangeOpacity) {
      onChangeOpacity(Math.max(0, Math.min(100, num)) / 100)
    }
  }

  const handleOpacityBlur = () => {
    const num = Number(opacityText)
    const clamped = Number.isNaN(num) ? 100 : Math.max(0, Math.min(100, num))
    setOpacityText(String(clamped))
    onChangeOpacity?.(clamped / 100)
  }

  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      {/* Pill Container */}
      <div className="flex flex-1 items-center rounded-lg border border-input/80 bg-field/70 px-2.5 h-8.5 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field">
        {/* Color Swatch */}
        <button
          type="button"
          onClick={() => colorInputRef.current?.click()}
          className="relative size-4.5 shrink-0 rounded-md border border-black/25 dark:border-white/20 shadow-2xs cursor-pointer overflow-hidden transition-transform hover:scale-105"
          style={{ backgroundColor: '#' + hexValue }}
          title="Pick color"
        >
          <input
            ref={colorInputRef}
            type="color"
            value={'#' + hexValue}
            onChange={(e) => onChangeColor(e.target.value)}
            className="absolute inset-0 opacity-0 cursor-pointer pointer-events-none"
            tabIndex={-1}
          />
        </button>

        {/* Hex Text Input */}
        <input
          type="text"
          aria-label={ariaLabel}
          value={inputText}
          onChange={handleHexChange}
          onBlur={handleHexBlur}
          placeholder="000000"
          className="ml-2 w-16 bg-transparent font-mono text-xs uppercase font-medium text-foreground outline-none placeholder:text-muted-foreground/50"
        />

        {onChangeOpacity && (
          <>
            {/* Vertical Divider */}
            <span className="h-3.5 w-px bg-border/60 mx-1.5 shrink-0" aria-hidden="true" />

            {/* Opacity % */}
            <div className="flex items-center ml-auto">
              <input
                type="text"
                value={opacityText}
                onChange={handleOpacityChange}
                onBlur={handleOpacityBlur}
                className="w-7 text-right bg-transparent font-mono text-xs text-foreground outline-none disabled:opacity-50"
              />
              <span className="ml-0.5 select-none font-mono text-[10px] text-muted-foreground">%</span>
            </div>
          </>
        )}
      </div>

      {/* Visibility Toggle Button */}
      {onToggleHidden && (
        <FigmaIconButton title={hidden ? 'Show' : 'Hide'} onClick={onToggleHidden} className="h-7.5 w-7">
          {hidden ? (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="text-muted-foreground/50"
            >
              <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
              <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
              <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
              <line x1="2" x2="22" y1="2" y2="22" />
            </svg>
          ) : (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </FigmaIconButton>
      )}

      {/* Remove Button */}
      {onRemove && (
        <FigmaIconButton title="Remove" onClick={onRemove} className="h-7.5 w-7">
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="5" x2="19" y1="12" y2="12" />
          </svg>
        </FigmaIconButton>
      )}
    </div>
  )
}
