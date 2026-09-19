import * as React from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface NumberInputProps extends Omit<React.ComponentProps<'input'>, 'onChange' | 'value' | 'defaultValue'> {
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
      ...props
    },
    ref,
  ) => {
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
        const strVal = String(clamped)
        if (!isControlled) {
          setInternalValue(strVal)
        }
        onValueChange?.(clamped)
        if (inputRef.current) {
          const event = new Event('change', { bubbles: true })
          Object.defineProperty(event, 'target', { value: { value: strVal } })
          onChange?.(event as unknown as React.ChangeEvent<HTMLInputElement>, clamped)
        }
      },
      [isControlled, max, min, onChange, onValueChange],
    )

    const handleIncrement = React.useCallback(
      (multiplier = 1) => {
        if (disabled) return
        const next = Math.round((numericValue + step * multiplier) * 1000) / 1000
        updateValue(next)
      },
      [disabled, numericValue, step, updateValue],
    )

    const handleDecrement = React.useCallback(
      (multiplier = 1) => {
        if (disabled) return
        const next = Math.round((numericValue - step * multiplier) * 1000) / 1000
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
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        handleIncrement(e.shiftKey ? 10 : 1)
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        handleDecrement(e.shiftKey ? 10 : 1)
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

    return (
      <div
        className={cn(
          'group relative flex h-8 w-full items-center rounded-lg border border-slate-200 bg-white text-slate-900 text-xs transition-colors focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500 dark:border-slate-700/80 dark:bg-[#0b1424] dark:text-white',
          disabled && 'opacity-50 cursor-not-allowed',
          className,
        )}
      >
        <input
          ref={inputRef}
          type="number"
          value={displayValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          min={min}
          max={max}
          step={step}
          className="h-full w-full min-w-0 bg-transparent px-2.5 py-1 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-slate-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          {...props}
        />

        {unit && <span className="mr-1 shrink-0 select-none text-[10px] text-slate-500 dark:text-slate-400 font-mono">{unit}</span>}

        <div className="flex h-full w-5 shrink-0 flex-col border-l border-slate-200 dark:border-slate-700/70 overflow-hidden rounded-r-lg">
          <button
            type="button"
            tabIndex={-1}
            disabled={!canIncrement}
            onMouseDown={(e) => {
              if (e.button !== 0) return
              e.preventDefault()
              startTimer(() => handleIncrement(e.shiftKey ? 10 : 1))
            }}
            onMouseUp={stopTimer}
            onMouseLeave={stopTimer}
            className="flex flex-1 items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200 dark:hover:bg-slate-700/50 dark:hover:text-white dark:active:bg-slate-700 transition disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-slate-400"
            aria-label="Tăng giá trị"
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
              startTimer(() => handleDecrement(e.shiftKey ? 10 : 1))
            }}
            onMouseUp={stopTimer}
            onMouseLeave={stopTimer}
            className="flex flex-1 items-center justify-center border-t border-slate-200 dark:border-slate-700/70 text-slate-400 hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200 dark:hover:bg-slate-700/50 dark:hover:text-white dark:active:bg-slate-700 transition disabled:opacity-25 disabled:hover:bg-transparent disabled:hover:text-slate-400"
            aria-label="Giảm giá trị"
          >
            <ChevronDown size={11} strokeWidth={2.5} />
          </button>
        </div>
      </div>
    )
  },
)

NumberInput.displayName = 'NumberInput'

export { NumberInput }
