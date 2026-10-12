import * as React from 'react'
import { cn } from '@/utils/cn'

export interface SwitchProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'role' | 'onChange'> {
  checked?: boolean
  defaultChecked?: boolean
  onCheckedChange?: (checked: boolean) => void
  /** `sm` is a compact track for dense panels (inspector rows). */
  size?: 'default' | 'sm'
}

/**
 * Công tắc bật/tắt theo chuẩn shadcn/ui (API `checked` / `onCheckedChange`),
 * dựng trên `<button role="switch">` gốc nên không cần thêm dependency Radix.
 */
const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ className, checked, defaultChecked = false, onCheckedChange, onClick, size = 'default', ...props }, ref) => {
    const [uncontrolledChecked, setUncontrolledChecked] = React.useState(defaultChecked)
    const isChecked = checked ?? uncontrolledChecked
    const state = isChecked ? 'checked' : 'unchecked'

    return (
      <button
        {...props}
        ref={ref}
        type="button"
        role="switch"
        aria-checked={isChecked}
        data-state={state}
        onClick={(event) => {
          onClick?.(event)
          if (event.defaultPrevented) return
          if (checked === undefined) setUncontrolledChecked(!isChecked)
          onCheckedChange?.(!isChecked)
        }}
        className={cn(
          'peer inline-flex shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent shadow-xs transition-colors duration-150',
          size === 'sm' ? 'h-5 w-9' : 'h-6 w-11',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
          'disabled:cursor-not-allowed disabled:opacity-50',
          'data-[state=checked]:bg-primary data-[state=unchecked]:bg-slate-300 dark:data-[state=unchecked]:bg-slate-700',
          className,
        )}
      >
        <span
          aria-hidden="true"
          data-state={state}
          className={cn(
            'pointer-events-none block rounded-full bg-white shadow-sm transition-transform duration-150',
            size === 'sm'
              ? 'size-4 data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0'
              : 'size-5 data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0',
          )}
        />
      </button>
    )
  },
)
Switch.displayName = 'Switch'

export { Switch }
