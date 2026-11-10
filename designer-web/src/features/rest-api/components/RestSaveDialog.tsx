import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Spinner } from '@/common/components/ui/spinner'
import { Textarea } from '@/common/components/ui/textarea'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { createRestSaveSchema, type RestSaveValues } from '../schemas/rest-api.schema'

export interface RestSaveDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** True when the request is saved as a copy of an open function. */
  copy: boolean
  initialName: string
  initialDescription: string
  existingNames: readonly string[]
  saving: boolean
  error?: string
  onSubmit: (values: RestSaveValues) => void
}

/** Name and description of a saved request. The name must be unique in the project. */
export function RestSaveDialog({
  open,
  onOpenChange,
  copy,
  initialName,
  initialDescription,
  existingNames,
  saving,
  error,
  onSubmit,
}: RestSaveDialogProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const schema = useMemo(() => createRestSaveSchema(existingNames), [existingNames])
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RestSaveValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: initialName, description: initialDescription },
  })

  useEffect(() => {
    if (open) reset({ name: initialName, description: initialDescription })
  }, [open, initialName, initialDescription, reset])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent aria-describedby={undefined} className="max-w-md">
        <DialogHeader>
          <DialogTitle>{copy ? t('restApi.saveDialog.copyTitle') : t('restApi.saveDialog.title')}</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" noValidate onSubmit={handleSubmit(onSubmit)}>
          <Input
            label={t('restApi.saveDialog.name')}
            placeholder={t('restApi.saveDialog.namePlaceholder')}
            hint={t('restApi.saveDialog.nameHint')}
            error={fieldError(errors.name)}
            autoFocus
            {...register('name')}
          />
          <Textarea
            label={t('restApi.saveDialog.description')}
            placeholder={t('restApi.saveDialog.descriptionPlaceholder')}
            rows={3}
            error={fieldError(errors.description)}
            {...register('description')}
          />
          {error && <FormErrorAlert message={error} />}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('restApi.saveDialog.cancel')}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Spinner className="size-3.5" />}
              {t('restApi.saveDialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
