import type { ReactNode } from 'react'
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type SelectTriggerProps,
} from '@/common/components/ui/select'
import { useFieldError } from './useFieldError'

export interface FormSelectOption {
  value: string
  label: ReactNode
  disabled?: boolean
}

export interface FormSelectProps<TFieldValues extends FieldValues> extends Pick<
  SelectTriggerProps,
  'id' | 'label' | 'hint' | 'labelPlacement' | 'containerClassName' | 'labelClassName' | 'className' | 'required'
> {
  control: Control<TFieldValues>
  name: FieldPath<TFieldValues>
  options: readonly FormSelectOption[]
  placeholder?: ReactNode
  disabled?: boolean
  /** Runs after the field value changes, e.g. to reset dependent fields. */
  onValueChange?: (value: string) => void
}

/** `Select` bound to a react-hook-form field; the trigger receives focus when the field is invalid. */
export function FormSelect<TFieldValues extends FieldValues>({
  control,
  name,
  options,
  placeholder,
  disabled,
  onValueChange,
  ...triggerProps
}: FormSelectProps<TFieldValues>) {
  const fieldError = useFieldError()

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { name: fieldName, value, onChange, onBlur, ref, disabled: fieldDisabled }, fieldState }) => (
        <Select
          name={fieldName}
          value={value ?? ''}
          disabled={disabled ?? fieldDisabled}
          onValueChange={(next) => {
            onChange(next)
            onValueChange?.(next)
          }}
        >
          <SelectTrigger ref={ref} onBlur={onBlur} error={fieldError(fieldState.error)} {...triggerProps}>
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value} disabled={option.disabled}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  )
}
