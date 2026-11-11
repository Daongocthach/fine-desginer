import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useCreateVariable } from '@/features/variables/hooks'
import { VARIABLE_NAME_MAX_LENGTH, variableNameError } from '@/features/variables/utils/variable.utils'

/** Creates a STRING internal variable (the token holder) and hands its name back. */
export function RestCreateVariableDialog({
  projectId,
  onCreated,
  onOpenChange,
}: {
  projectId: string
  onCreated: (name: string) => void
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [touched, setTouched] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const create = useCreateVariable(projectId)
  const nameError = variableNameError(name)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setTouched(true)
    if (nameError) return
    setServerError(null)
    try {
      const trimmed = name.trim()
      await create.mutateAsync({ name: trimmed, dataType: 'STRING' })
      toast.success(t('variables.toast.created', { name: trimmed }))
      onCreated(trimmed)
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
            <DialogTitle>{t('restApi.auth.createVariable.title')}</DialogTitle>
          </DialogHeader>
          <Input
            label={t('restApi.auth.createVariable.name')}
            required
            autoFocus
            value={name}
            maxLength={VARIABLE_NAME_MAX_LENGTH}
            placeholder={t('restApi.auth.createVariable.namePlaceholder')}
            hint={t('restApi.auth.createVariable.hint')}
            className="font-mono text-xs"
            onChange={(event) => {
              setName(event.target.value)
              setServerError(null)
            }}
            onBlur={() => setTouched(true)}
            error={touched && nameError ? t(`variables.form.nameError.${nameError}`) : undefined}
          />
          {serverError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {serverError}
            </p>
          )}
          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" disabled={create.isPending} onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {t('restApi.auth.createVariable.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
