import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useCreateVariable, useUpdateVariable } from '../hooks'
import {
  VARIABLE_DATA_TYPES,
  VARIABLE_SCOPES,
  type ProjectVariable,
  type VariableDataType,
  type VariableScope,
} from '../types'
import { VARIABLE_NAME_MAX_LENGTH, variableNameError } from '../utils/variable.utils'

interface VariableFormDialogProps {
  projectId: string
  /** Variable to edit; null creates a new one. */
  variable: ProjectVariable | null
  onOpenChange: (open: boolean) => void
}

/** Create or edit a variable: a name, a data type and a scope (the value starts as null). */
export function VariableFormDialog({ projectId, variable, onOpenChange }: VariableFormDialogProps) {
  const { t } = useTranslation()
  const [name, setName] = useState(variable?.name ?? '')
  const [dataType, setDataType] = useState<VariableDataType>(variable?.dataType ?? 'NUMBER')
  const [scope, setScope] = useState<VariableScope>(variable?.scope ?? 'PROJECT')
  const [touched, setTouched] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateVariable(projectId)
  const update = useUpdateVariable(projectId)
  const pending = create.isPending || update.isPending
  const nameError = variableNameError(name)
  const typeChanged = Boolean(variable && variable.dataType !== dataType)
  const scopeChanged = Boolean(variable && variable.scope !== scope)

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
          ...(scopeChanged ? { scope } : {}),
        })
        toast.success(t('variables.toast.updated'))
      } else {
        await create.mutateAsync({ name: name.trim(), dataType, scope })
        toast.success(t('variables.toast.created', { name: name.trim() }))
      }
      onOpenChange(false)
    } catch (error) {
      setServerError(getErrorMessage(error, t('variables.saveFailed')))
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="sm:max-w-md">
        <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
          <DialogHeader>
            <DialogTitle>{variable ? t('variables.form.editTitle') : t('variables.form.createTitle')}</DialogTitle>
          </DialogHeader>

          <Input
            id="variable-name"
            label={t('variables.form.name')}
            required
            autoFocus
            value={name}
            maxLength={VARIABLE_NAME_MAX_LENGTH}
            placeholder="temperature_chamber"
            className="font-mono text-xs"
            onChange={(event) => {
              setName(event.target.value)
              setServerError(null)
            }}
            onBlur={() => setTouched(true)}
            error={touched && nameError ? t(`variables.form.nameError.${nameError}`) : undefined}
          />

          <Select value={dataType} onValueChange={(value) => setDataType(value as VariableDataType)}>
            <SelectTrigger
              id="variable-type"
              label={t('variables.form.dataType')}
              required
              hint={typeChanged ? t('variables.form.typeChangeHint') : undefined}
              className="text-xs"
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

          <Select value={scope} onValueChange={(value) => setScope(value as VariableScope)}>
            <SelectTrigger
              id="variable-scope"
              label={t('variables.scope.label')}
              required
              hint={scopeChanged ? t('variables.scope.changeHint') : t(`variables.scope.description.${scope}`)}
              className="text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              {VARIABLE_SCOPES.map((item) => (
                <SelectItem key={item} value={item} className="text-xs rounded-lg">
                  {t(`variables.scope.${item === 'SESSION' ? 'session' : 'project'}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div className="rounded-lg border border-border/60 bg-muted/30 p-2.5 text-2xs text-muted-foreground">
            {t('variables.form.initialValue')}
          </div>

          {serverError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {serverError}
            </p>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {variable ? t('common.save') : t('variables.form.create')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
