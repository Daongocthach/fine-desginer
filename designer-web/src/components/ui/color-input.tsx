import * as React from 'react'
import { cn } from '@/lib/utils'
import { FormField } from './form-field'
import { hasFieldChrome, joinIds, useFieldIds } from './form-field.utils'
import { Input, type InputProps } from './input'

export interface ColorInputProps extends Omit<InputProps, 'type' | 'value' | 'onChange' | 'startIcon'> {
  value: string
  onValueChange: (value: string) => void
  /** Màu hiển thị trên ô chọn màu khi giá trị hiện tại không phải mã hex hợp lệ. */
  fallbackColor?: string
  /** Nhãn truy cập cho ô chọn màu (mặc định dùng `label` nếu là chuỗi). */
  pickerAriaLabel?: string
  /** Class bổ sung cho ô chọn màu (kích thước swatch). */
  swatchClassName?: string
}

/** Chuẩn hóa giá trị về `#rrggbb` cho `<input type="color">`. */
function toPickerHex(value: string, fallback: string) {
  const trimmed = value.trim()
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase()
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const [, r, g, b] = trimmed
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  return fallback
}

/** Ô chọn màu: swatch + ô nhập mã màu, dùng chung nhãn và nền theo theme như các field khác. */
const ColorInput = React.forwardRef<HTMLInputElement, ColorInputProps>(
  (
    {
      value,
      onValueChange,
      fallbackColor = '#ffffff',
      pickerAriaLabel,
      swatchClassName,
      id,
      required,
      disabled,
      label,
      hint,
      error,
      labelPlacement,
      containerClassName,
      labelClassName,
      className,
      'aria-describedby': ariaDescribedBy,
      'aria-invalid': ariaInvalid,
      ...props
    },
    ref,
  ) => {
    const withChrome = hasFieldChrome({ label, hint, error })
    const { controlId, hintId, errorId } = useFieldIds(id, { hint, error })

    const row = (
      <div className={cn('flex min-w-0 items-center gap-2', !withChrome && containerClassName)}>
        <input
          type="color"
          value={toPickerHex(value, fallbackColor)}
          onChange={(event) => onValueChange(event.target.value)}
          disabled={disabled}
          aria-label={pickerAriaLabel ?? (typeof label === 'string' ? label : undefined)}
          className={cn(
            'h-8 w-9 shrink-0 cursor-pointer rounded-lg border border-input bg-field p-1 shadow-xs transition-colors hover:border-foreground/20 focus-visible:border-primary focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50',
            '[&::-moz-color-swatch]:rounded-md [&::-moz-color-swatch]:border-none [&::-webkit-color-swatch]:rounded-md [&::-webkit-color-swatch]:border-none [&::-webkit-color-swatch-wrapper]:p-0',
            swatchClassName,
          )}
        />
        <Input
          ref={ref}
          id={withChrome ? controlId : id}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          disabled={disabled}
          required={required}
          aria-invalid={errorId ? true : ariaInvalid}
          aria-describedby={joinIds(ariaDescribedBy, hintId, errorId)}
          className={cn('h-8 flex-1 font-mono text-xs', className)}
          {...props}
        />
      </div>
    )

    if (!withChrome) return row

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
        {row}
      </FormField>
    )
  },
)
ColorInput.displayName = 'ColorInput'

export { ColorInput }
