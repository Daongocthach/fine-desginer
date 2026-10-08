import * as React from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/utils/cn'
import { FormField } from './form-field'
import { fieldSurfaceClassName, hasFieldChrome, joinIds, useFieldIds, type FieldChromeProps } from './form-field.utils'

export interface NumberInputProps
  extends Omit<React.ComponentProps<'input'>, 'onChange' | 'value' | 'defaultValue'>, FieldChromeProps {
  value?: number | string
  defaultValue?: number | string
  min?: number
  max?: number
  step?: number
  unit?: string
  onValueChange?: (value: number) => void
  onChange?: (event: React.ChangeEvent<HTMLInputElement>, value: number) => void
}

const NumberInput = React.forwardRef<HTMLInputElement, NumberInputProps>(
  (
    {
      className,
      value,
      defaultValue,
      min = -Infinity,
      max = Infinity,
      step = 1,
      unit,
      disabled,
      onValueChange,
      onChange,
      onKeyDown,
      id,
      required,
      label,
      hint,
      error,
      labelPlacement,
      containerClassName,
      labelClassName,
      'aria-describedby': ariaDescribedBy,
      'aria-invalid': ariaInvalid,
      ...props
    },
    ref,
  ) => {
    const { t } = useTranslation()
    const withChrome = hasFieldChrome({ label, hint, error })
    const { controlId, hintId, errorId } = useFieldIds(id, { hint, error })
    const inputRef = React.useRef<HTMLInputElement>(null)
    React.useImperativeHandle(ref, () => inputRef.current as HTMLInputElement)

    const [internalValue, setInternalValue] = React.useState<string>(() => {
      if (value !== undefined) return String(value)
      if (defaultValue !== undefined) return String(defaultValue)
      return '0'
    })

    const isControlled = value !== undefined
    const displayValue = isControlled ? String(value ?? '') : internalValue

    const numericValue = React.useMemo(() => {
      const parsed = parseFloat(displayValue)
      return isNaN(parsed) ? 0 : parsed
    }, [displayValue])

    const updateValue = React.useCallback(
      (nextVal: number) => {
        const clamped = Math.min(max, Math.max(min, nextVal))
        const rounded = Math.round(clamped * 10) / 10
        const strVal = String(rounded)
        if (!isControlled) {
          setInternalValue(strVal)
        }
        onValueChange?.(rounded)
        if (inputRef.current) {
          const event = new Event('change', { bubbles: true })
          Object.defineProperty(event, 'target', { value: { value: strVal } })
          onChange?.(event as unknown as React.ChangeEvent<HTMLInputElement>, rounded)
        }
      },
      [isControlled, max, min, onChange, onValueChange],
    )

    const handleIncrement = React.useCallback(
      (multiplier = 1) => {
        if (disabled) return
        const next = Math.round((numericValue + step * multiplier) * 10) / 10
        updateValue(next)
      },
      [disabled, numericValue, step, updateValue],
    )

    const handleDecrement = React.useCallback(
      (multiplier = 1) => {
        if (disabled) return
        const next = Math.round((numericValue - step * multiplier) * 10) / 10
        updateValue(next)
      },
      [disabled, numericValue, step, updateValue],
    )

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value
      if (!isControlled) {
        setInternalValue(val)
      }
      const parsed = parseFloat(val)
      if (!isNaN(parsed)) {
        onValueChange?.(parsed)
      }
      onChange?.(e, isNaN(parsed) ? 0 : parsed)
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (disabled) return
      const mult = e.shiftKey ? 10 : (e.altKey || e.ctrlKey) ? 0.1 : 1
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        handleIncrement(mult)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        handleDecrement(mult)
      }
      onKeyDown?.(e)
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

    const canIncrement = !disabled && numericValue < max
    const canDecrement = !disabled && numericValue > min

    const stepperButtonClassName =
      'flex flex-1 items-center justify-center text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground active:bg-foreground/10 disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-muted-foreground'

    const control = (
      <div
        className={cn(
          fieldSurfaceClassName,
          'group relative flex h-8 w-full items-center overflow-hidden text-xs',
          'focus-within:border-primary focus-within:bg-field',
          errorId && 'border-destructive/70 focus-within:border-destructive',
          disabled && 'cursor-not-allowed opacity-50 hover:border-input hover:bg-field',
          className,
        )}
      >
        <input
          ref={inputRef}
          type="number"
          id={withChrome ? controlId : id}
          required={required}
          aria-invalid={errorId ? true : ariaInvalid}
          aria-describedby={joinIds(ariaDescribedBy, hintId, errorId)}
          value={displayValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          min={min}
          max={max}
          step={step ?? 0.1}
          className="h-full w-full min-w-0 bg-transparent px-2.5 py-1 font-mono text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-none disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          {...props}
        />

        {unit && (
          <span className="mr-1.5 shrink-0 select-none font-mono text-[10px] text-muted-foreground">{unit}</span>
        )}

        <div className="flex h-full w-5 shrink-0 flex-col border-l border-input">
          <button
            type="button"
            tabIndex={-1}
            disabled={!canIncrement}
            onMouseDown={(e) => {
              if (e.button !== 0) return
              e.preventDefault()
              const mult = e.shiftKey ? 10 : (e.altKey || e.ctrlKey) ? 0.1 : 1
              startTimer(() => handleIncrement(mult))
            }}
            onMouseUp={stopTimer}
            onMouseLeave={stopTimer}
            className={stepperButtonClassName}
            aria-label={t('common.increaseValue')}
          >
            <ChevronUp size={11} strokeWidth={2.5} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            disabled={!canDecrement}
            onMouseDown={(e) => {
              if (e.button !== 0) return
              e.preventDefault()
              const mult = e.shiftKey ? 10 : (e.altKey || e.ctrlKey) ? 0.1 : 1
              startTimer(() => handleDecrement(mult))
            }}
            onMouseUp={stopTimer}
            onMouseLeave={stopTimer}
            className={cn(stepperButtonClassName, 'border-t border-input')}
            aria-label={t('common.decreaseValue')}
          >
            <ChevronDown size={11} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    )

    if (!withChrome) return control

    return (
      <FormField
        label={label}
        hint={hint}
        error={error}
        required={required}
        labelPlacement={labelPlacement}
        labelClassName={labelClassName}
        htmlFor={controlId}
        hintId={hintId}
        errorId={errorId}
        className={containerClassName}
      >
        {control}
      </FormField>
    )
  },
)

NumberInput.displayName = 'NumberInput'

export { NumberInput }
