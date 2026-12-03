import { Controller, type UseFormReturn } from 'react-hook-form'
import type { MutableRefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { useFieldError } from '@/common/components/form/useFieldError'
import { DATABASE_TYPE_LABELS, DATABASE_TYPES } from '../constants'
import type { DatabaseConnectionFormValues } from '../schemas'
import type { DatabaseType } from '../types'
import { nextPortForType } from '../utils/database-connection.utils'

interface DatabaseConnectionGeneralStepProps {
  form: UseFormReturn<DatabaseConnectionFormValues>
  previousTypeRef: MutableRefObject<DatabaseType>
}

/** Step 1: name and database type. */
export function DatabaseConnectionGeneralStep({ form, previousTypeRef }: DatabaseConnectionGeneralStepProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const {
    register,
    control,
    setValue,
    getValues,
    formState: { errors },
  } = form
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <Label htmlFor="db-name" required>
          {t('databaseConnections.form.name')}
        </Label>
        <Input id="db-name" maxLength={150} autoFocus {...register('name')} aria-invalid={Boolean(errors.name)} />
        {errors.name && <p className="text-xs text-destructive">{fieldError(errors.name)}</p>}
      </div>

      <div className="space-y-1">
        <Label htmlFor="db-type">{t('databaseConnections.form.type')}</Label>
        <Controller
          control={control}
          name="type"
          render={({ field }) => (
            <Select
              value={field.value}
              onValueChange={(val: DatabaseType) => {
                field.onChange(val)
                setValue('port', nextPortForType(previousTypeRef.current, val, getValues('port')), {
                  shouldValidate: true,
                  shouldDirty: true,
                })
                previousTypeRef.current = val
              }}
            >
              <SelectTrigger id="db-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DATABASE_TYPES.map((dt) => (
                  <SelectItem key={dt} value={dt}>
                    {DATABASE_TYPE_LABELS[dt]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
    </div>
  )
}
