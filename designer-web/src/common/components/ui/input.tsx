import * as React from 'react'
import { SymbolPicker } from './symbol-picker'
import { useSymbolInsertion } from './use-symbol-insertion'
import { cn } from '@/utils/cn'
import { FormField } from './form-field'
import { fieldSurfaceClassName, hasFieldChrome, joinIds, useFieldIds, type FieldChromeProps } from './form-field.utils'

export interface InputProps extends React.ComponentProps<'input'>, FieldChromeProps {
  /** Icon hiển thị ở đầu ô nhập (ví dụ icon tìm kiếm). */
  enableSymbols?: boolean
  startIcon?: React.ReactNode
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      enableSymbols = false,
      type,
      id,
      required,
      label,
      hint,
      error,
      labelPlacement,
      containerClassName,
      labelClassName,
      startIcon,
      'aria-describedby': ariaDescribedBy,
      'aria-invalid': ariaInvalid,
      ...props
    },
    ref,
  ) => {
    const symbols = useSymbolInsertion(ref)
    const showSymbols = enableSymbols && !props.disabled && !props.readOnly && (!type || type === 'text')
    const withChrome = hasFieldChrome({ label, hint, error })
    const { controlId, hintId, errorId } = useFieldIds(id, { hint, error })

    const input = (
      <input
        ref={symbols.ref}
        type={type}
        id={withChrome ? controlId : id}
        required={required}
        aria-invalid={errorId ? true : ariaInvalid}
        aria-describedby={joinIds(ariaDescribedBy, hintId, errorId)}
        className={cn(
          fieldSurfaceClassName,
          'flex h-(--control-h) w-full min-w-0 px-3 py-1.5 text-sm outline-none',
          'placeholder:text-placeholder selection:bg-primary/20',
          'file:mr-3 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground',
          'focus-visible:border-primary focus-visible:bg-field',
          'aria-invalid:border-destructive/70 aria-invalid:focus-visible:border-destructive',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-input disabled:hover:bg-field',
          startIcon ? 'pl-9' : undefined,
          className,
          showSymbols && 'pr-8',
        )}
        {...props}
      />
    )

    const control =
      startIcon || showSymbols ? (
        <div className={cn('group/input group/symbol relative min-w-0 w-full', !withChrome && containerClassName)}>
          {startIcon && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 items-center text-muted-foreground transition-colors group-focus-within/input:text-foreground"
            >
              {startIcon}
            </span>
          )}
          {input}
          {showSymbols && <SymbolPicker onInsert={symbols.insert} onRestoreFocus={symbols.restoreFocus} />}
        </div>
      ) : (
        input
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
Input.displayName = 'Input'

export { Input }
