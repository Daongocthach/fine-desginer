import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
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
import { toast } from '@/common/components/ui/sonner'
import { TAG_NAME_MAX_LENGTH } from '@/features/datasources/utils/opc-ua.utils'
import { useUpdateTag } from '@/features/tags/hooks'
import { tagNameSchema, type TagNameFormValues } from '@/features/tags/schemas'
import { getErrorMessage } from '@/services/api'

interface RenameTagTarget {
  id: string
  name: string
}

interface RenameTagDialogProps {
  projectId: string
  /** Tag being renamed; null closes the dialog. */
  tag: RenameTagTarget | null
  onClose: () => void
}

export function RenameTagDialog({ projectId, tag, onClose }: RenameTagDialogProps) {
  return (
    <Dialog open={Boolean(tag)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {tag && <RenameTagForm key={tag.id} projectId={projectId} tag={tag} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function RenameTagForm({ projectId, tag, onClose }: { projectId: string; tag: RenameTagTarget; onClose: () => void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const updateTag = useUpdateTag()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<TagNameFormValues>({
    resolver: zodResolver(tagNameSchema),
    defaultValues: { name: tag.name },
  })

  const onSubmit = handleSubmit(async (values) => {
    if (values.name === tag.name) {
      onClose()
      return
    }
    try {
      await updateTag.mutateAsync({ id: tag.id, projectId, payload: { name: values.name } })
      toast.success(t('designer.dataTab.toast.renamed', { name: values.name }))
      onClose()
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('designer.dataTab.toast.renameFailed')) })
    }
  })

  const pending = isSubmitting || updateTag.isPending
  return (
    <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
      <DialogHeader>
        <DialogTitle>{t('designer.dataTab.renameDialog.title')}</DialogTitle>
        <DialogDescription className="sr-only">{t('designer.dataTab.renameDialog.description')}</DialogDescription>
      </DialogHeader>

      <FormErrorAlert message={errors.root?.server?.message} className="p-2.5 text-xs" />

      <Input
        label={t('designer.dataTab.fields.name')}
        required
        autoFocus
        maxLength={TAG_NAME_MAX_LENGTH}
        error={fieldError(errors.name)}
        {...register('name')}
      />

      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onClose} disabled={pending}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? t('common.saving') : t('common.save')}
        </Button>
      </DialogFooter>
    </form>
  )
}
