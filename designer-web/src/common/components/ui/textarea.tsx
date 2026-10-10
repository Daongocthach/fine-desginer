import * as React from 'react'
import { SymbolPicker } from './symbol-picker'
import { useSymbolInsertion } from './use-symbol-insertion'
import { cn } from '@/utils/cn'
import { FormField } from './form-field'
import { fieldSurfaceClassName, hasFieldChrome, joinIds, useFieldIds, type FieldChromeProps } from './form-field.utils'

export type TextareaProps = React.ComponentProps<'textarea'> & FieldChromeProps & { enableSymbols?: boolean }

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      className,
      enableSymbols = false,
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
    const symbols = useSymbolInsertion(ref)
    const showSymbols = enableSymbols && !props.disabled && !props.readOnly
    const withChrome = hasFieldChrome({ label, hint, error })
    const { controlId, hintId, errorId } = useFieldIds(id, { hint, error })

    const textarea = (
      <textarea
        ref={symbols.ref}
        id={withChrome ? controlId : id}
        required={required}
        aria-invalid={errorId ? true : ariaInvalid}
        aria-describedby={joinIds(ariaDescribedBy, hintId, errorId)}
        className={cn(
          fieldSurfaceClassName,
          'flex min-h-[60px] w-full px-3 py-2 text-sm outline-none',
          'placeholder:text-muted-foreground/70 selection:bg-primary/20',
          'focus-visible:border-primary focus-visible:bg-field',
          'aria-invalid:border-destructive/70 aria-invalid:focus-visible:border-destructive',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-input disabled:hover:bg-field',
          className,
          showSymbols && 'pr-8',
        )}
        {...props}
      />
    )

    const control = showSymbols ? (
      <div className="group/symbol relative min-w-0 w-full">
        {textarea}
        <SymbolPicker onInsert={symbols.insert} onRestoreFocus={symbols.restoreFocus} />
      </div>
    ) : (
      textarea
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
Textarea.displayName = 'Textarea'

export { Textarea }
