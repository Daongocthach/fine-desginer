import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useCreateVariable, useUpdateVariable } from '../hooks'
import { VARIABLE_DATA_TYPES, type ProjectVariable, type VariableDataType } from '../types'
import { VARIABLE_NAME_MAX_LENGTH, variableNameError } from '../utils/variable.utils'

interface VariableFormDialogProps {
  projectId: string
  /** Variable to edit; null creates a new one. */
  variable: ProjectVariable | null
  onOpenChange: (open: boolean) => void
}

/** Create or edit a variable: only a name and a data type (the value starts as null). */
export function VariableFormDialog({ projectId, variable, onOpenChange }: VariableFormDialogProps) {
  const { t } = useTranslation()
  const [name, setName] = useState(variable?.name ?? '')
  const [dataType, setDataType] = useState<VariableDataType>(variable?.dataType ?? 'NUMBER')
  const [touched, setTouched] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateVariable(projectId)
  const update = useUpdateVariable(projectId)
  const pending = create.isPending || update.isPending
  const nameError = variableNameError(name)
  const typeChanged = Boolean(variable && variable.dataType !== dataType)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setTouched(true)
    if (nameError) return
    setServerError(null)
    try {
      if (variable) {
        await update.mutateAsync({
          id: variable.id,
          ...(name.trim() !== variable.name ? { name: name.trim() } : {}),
          ...(typeChanged ? { dataType } : {}),
        })
        toast.success(t('variables.toast.updated'))
      } else {
        await create.mutateAsync({ name: name.trim(), dataType })
        toast.success(t('variables.toast.created', { name: name.trim() }))
      }
      onOpenChange(false)
    } catch (error) {
      setServerError(getErrorMessage(error, t('variables.saveFailed')))
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-2xl border border-border/80 bg-card p-6 shadow-2xl">
        <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle className="text-base font-semibold tracking-tight text-foreground">
              {variable ? t('variables.form.editTitle') : t('variables.form.createTitle')}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground leading-relaxed">
              {t('variables.form.description')}
            </DialogDescription>
          </DialogHeader>

          <Input
            id="variable-name"
            label={t('variables.form.name')}
            required
            autoFocus
            value={name}
            maxLength={VARIABLE_NAME_MAX_LENGTH}
            placeholder="temperature_chamber"
            className="font-mono text-xs rounded-lg"
            onChange={(event) => {
              setName(event.target.value)
              setServerError(null)
            }}
            onBlur={() => setTouched(true)}
            hint={t('variables.form.nameHint')}
            error={touched && nameError ? t(`variables.form.nameError.${nameError}`) : undefined}
          />

          <Select value={dataType} onValueChange={(value) => setDataType(value as VariableDataType)}>
            <SelectTrigger
              id="variable-type"
              label={t('variables.form.dataType')}
              required
              hint={typeChanged ? t('variables.form.typeChangeHint') : undefined}
              className="text-xs rounded-lg"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              {VARIABLE_DATA_TYPES.map((type) => (
                <SelectItem key={type} value={type} className="text-xs rounded-lg">
                  {t(`variables.types.${type}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="rounded-lg border border-border/60 bg-muted/30 p-2.5 text-[11px] text-muted-foreground">
            {t('variables.form.initialValue')}
          </div>

          {serverError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {serverError}
            </p>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending} className="rounded-lg text-xs">
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={pending} className="rounded-lg text-xs bg-primary text-primary-foreground hover:bg-primary/90">
              {variable ? t('common.save') : t('variables.form.create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
