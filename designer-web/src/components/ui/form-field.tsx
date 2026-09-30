import * as React from 'react'
import { cn } from '@/lib/utils'
import { Label } from './label'
import { isRenderable, type FieldChromeProps } from './form-field.utils'

export interface FormFieldProps extends Omit<FieldChromeProps, 'containerClassName'> {
  /** id của control để nhãn liên kết qua `htmlFor`. Bỏ trống khi field chứa một nhóm control. */
  htmlFor?: string
  /** Hiển thị dấu `*` bắt buộc cạnh nhãn. */
  required?: boolean
  /** id cho dòng hint, để control tham chiếu qua `aria-describedby`. */
  hintId?: string
  /** id cho dòng lỗi, để control tham chiếu qua `aria-describedby`. */
  errorId?: string
  className?: string
  children: React.ReactNode
}

/**
 * Khung field chuẩn: nhãn + control + hint/error.
 * Dùng trực tiếp khi field chứa control tùy biến hoặc nhiều control (color picker, nhóm nút...).
 * Với `Input`, `Textarea`, `NumberInput`, `SelectTrigger`, ưu tiên truyền prop `label`.
 */
function FormField({
  label,
  hint,
  error,
  labelPlacement = 'top',
  labelClassName,
  htmlFor,
  required,
  hintId,
  errorId,
  className,
  children,
}: FormFieldProps) {
  const generatedId = React.useId()
  const labelId = `${htmlFor ?? generatedId}-label`
  const hasLabel = isRenderable(label)
  const hasError = isRenderable(error)
  const isGroup = hasLabel && !htmlFor

  const labelNode = hasLabel ? (
    <Label
      id={labelId}
      htmlFor={htmlFor}
      required={required}
      className={cn(
        'text-xs font-medium leading-4 text-muted-foreground transition-colors group-focus-within/field:text-foreground',
        hasError && 'text-destructive group-focus-within/field:text-destructive',
        labelPlacement === 'left' && 'shrink-0 whitespace-nowrap',
        labelClassName,
      )}
    >
      {label}
    </Label>
  ) : null

  return (
    <div
      role={isGroup ? 'group' : undefined}
      aria-labelledby={isGroup ? labelId : undefined}
      className={cn('group/field flex min-w-0 flex-col gap-1.5', className)}
    >
      {labelPlacement === 'left' ? (
        <div className="flex min-w-0 items-center gap-2.5">
          {labelNode}
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      ) : (
        <>
          {labelNode}
          {children}
        </>
      )}
      {isRenderable(hint) && (
        <p id={hintId} className="text-[11px] leading-4 text-muted-foreground">
          {hint}
        </p>
      )}
      {hasError && (
        <p id={errorId} role="alert" className="text-[11px] font-medium leading-4 text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

FormField.displayName = 'FormField'

export { FormField }
