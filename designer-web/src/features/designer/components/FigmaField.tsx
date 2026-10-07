import * as React from 'react'
import { cn } from '@/utils/cn'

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
 * Compact Figma-styled numeric input with inline prefix (e.g. X, Y, W, H, ∠, R)
 * and unit indicator, supporting keyboard increment/decrement with Shift (10x).
 */
export const FigmaNumberField = React.forwardRef<HTMLInputElement, FigmaNumberFieldProps>(
  (
    {
      prefix,
      value,
      onChange,
      min = -Infinity,
      max = Infinity,
      step = 1,
      unit,
      label,
      ariaLabel,
      className,
      disabled,
      placeholder,
    },
    ref,
  ) => {
    const inputRef = React.useRef<HTMLInputElement>(null)
    React.useImperativeHandle(ref, () => inputRef.current as HTMLInputElement)

    const [prevValue, setPrevValue] = React.useState(value)
    const [text, setText] = React.useState<string>(() => String(value ?? 0))
    const isControlled = value !== undefined

    if (isControlled && value !== prevValue) {
      setPrevValue(value)
      setText(String(value ?? 0))
    }

    const commit = React.useCallback(
      (val: number) => {
        const clamped = Math.min(max, Math.max(min, val))
        setText(String(clamped))
        onChange(clamped)
      },
      [max, min, onChange],
    )

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (disabled) return
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        const mult = e.shiftKey ? 10 : 1
        const current = parseFloat(text) || 0
        commit(current + step * mult)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        const mult = e.shiftKey ? 10 : 1
        const current = parseFloat(text) || 0
        commit(current - step * mult)
      } else if (e.key === 'Enter') {
        e.currentTarget.blur()
      }
    }

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value
      setText(val)
      const num = parseFloat(val)
      if (!isNaN(num)) {
        const clamped = Math.min(max, Math.max(min, num))
        onChange(clamped)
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

    const fieldLabel = ariaLabel || label || (typeof prefix === 'string' ? prefix : undefined)

    return (
      <div
        className={cn(
          'group relative flex h-8.5 w-full items-center rounded-lg border border-input/80 bg-field/70 px-2.5 text-xs transition-colors',
          'hover:border-input focus-within:border-primary focus-within:bg-field focus-within:ring-1 focus-within:ring-primary/25',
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
          step={step}
          value={isControlled ? text : undefined}
          defaultValue={!isControlled ? value : undefined}
          onChange={handleChange}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="h-full w-full min-w-0 bg-transparent font-mono text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        {unit && (
          <span className="ml-0.5 shrink-0 select-none font-mono text-[10px] text-muted-foreground/70">{unit}</span>
        )}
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
      <div className="flex flex-1 items-center rounded-lg border border-input/80 bg-field/70 px-2.5 h-8.5 transition-colors hover:border-input focus-within:border-primary focus-within:bg-field focus-within:ring-1 focus-within:ring-primary/25">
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

        {/* Vertical Divider */}
        <span className="h-3.5 w-px bg-border/60 mx-1.5 shrink-0" aria-hidden="true" />

        {/* Opacity % */}
        <div className="flex items-center ml-auto">
          <input
            type="text"
            value={opacityText}
            onChange={handleOpacityChange}
            onBlur={handleOpacityBlur}
            disabled={!onChangeOpacity}
            className="w-7 text-right bg-transparent font-mono text-xs text-foreground outline-none disabled:opacity-50"
          />
          <span className="ml-0.5 select-none font-mono text-[10px] text-muted-foreground">%</span>
        </div>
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
