import * as React from 'react'
import { cn } from '@/lib/utils'
import { FormField } from './form-field'
import { fieldSurfaceClassName, hasFieldChrome, joinIds, useFieldIds, type FieldChromeProps } from './form-field.utils'

export type TextareaProps = React.ComponentProps<'textarea'> & FieldChromeProps

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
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
    const withChrome = hasFieldChrome({ label, hint, error })
    const { controlId, hintId, errorId } = useFieldIds(id, { hint, error })

    const textarea = (
      <textarea
        ref={ref}
        id={withChrome ? controlId : id}
        required={required}
        aria-invalid={errorId ? true : ariaInvalid}
        aria-describedby={joinIds(ariaDescribedBy, hintId, errorId)}
        className={cn(
          fieldSurfaceClassName,
          'flex min-h-[60px] w-full px-3 py-2 text-sm outline-none',
          'placeholder:text-muted-foreground/70 selection:bg-primary/20',
          'focus-visible:border-primary focus-visible:bg-field focus-visible:ring-[3px] focus-visible:ring-primary/20',
          'aria-invalid:border-destructive/70 aria-invalid:focus-visible:border-destructive aria-invalid:focus-visible:ring-destructive/20',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-input disabled:hover:bg-field',
          className,
        )}
        {...props}
      />
    )

    if (!withChrome) return textarea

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
        {textarea}
      </FormField>
    )
  },
)
Textarea.displayName = 'Textarea'

export { Textarea }
