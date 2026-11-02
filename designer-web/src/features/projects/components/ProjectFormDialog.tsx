import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, FormSelect, useFieldError } from '@/common/components/form'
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
import { Textarea } from '@/common/components/ui/textarea'
import { getErrorMessage } from '@/services/api'
import { PROJECT_CODE_MAX_LENGTH, PROJECT_DESCRIPTION_MAX_LENGTH, PROJECT_NAME_MAX_LENGTH } from '../constants'
import { useProjectImageSelection } from '../hooks/useProjectImageSelection'
import { useCreateProject, useUpdateProject, useUploadProjectThumbnail } from '../hooks/useProjects'
import { projectSchema, type ProjectFormValues } from '../schemas'
import type { Project } from '../types'
import { toCreateProjectPayload, toProjectFormValues, toUpdateProjectPayload } from '../utils/project.mapper'
import { ProjectThumbnailPicker } from './form/ProjectThumbnailPicker'

interface ProjectFormDialogProps {
  open: boolean
  /** Project being edited; null to create one. */
  project: Project | null
  /** Picks the preset thumbnail of a new project. */
  presetIndex?: number
  onClose: () => void
}

export function ProjectFormDialog({ open, project, presetIndex = 0, onClose }: ProjectFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && <ProjectForm key={project?.id ?? 'new'} project={project} presetIndex={presetIndex} onClose={onClose} />}
    </Dialog>
  )
}

function ProjectForm({ project, presetIndex, onClose }: Omit<ProjectFormDialogProps, 'open'>) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const createProject = useCreateProject()
  const updateProject = useUpdateProject()
  const uploadThumbnail = useUploadProjectThumbnail()
  const image = useProjectImageSelection()
  // Set once a new project exists, so a retry after a failed upload updates it instead of creating a duplicate.
  const [createdProject, setCreatedProject] = useState<Project | null>(null)
  const savedProject = project ?? createdProject
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: toProjectFormValues(project, presetIndex),
  })
  const statusOptions = [
    { value: 'STOPPED', label: t('projects.status.stopped') },
    { value: 'RUNNING', label: t('projects.status.running') },
  ]

  const onSubmit = handleSubmit(async (values) => {
    let saved: Project
    try {
      saved = savedProject
        ? await updateProject.mutateAsync({ id: savedProject.id, payload: toUpdateProjectPayload(values) })
        : await createProject.mutateAsync(toCreateProjectPayload(values))
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('projects.toast.saveFailed')) })
      return
    }
    if (!savedProject) setCreatedProject(saved)

    if (image.file) {
      try {
        saved = await uploadThumbnail.mutateAsync({ id: saved.id, image: image.file })
      } catch (error) {
        // The project itself is saved; keep the dialog open so the upload can be retried.
        const message = getErrorMessage(error, t('errors.generic'))
        toast.warning(t('projects.toast.savedImageFailed', { name: saved.name, message }))
        setError('root.server', { message: t('projects.toast.imageFailed', { message }) })
        return
      }
    }

    toast.success(
      project ? t('projects.toast.updated', { name: saved.name }) : t('projects.toast.created', { name: saved.name }),
    )
    onClose()
  })

  return (
    <DialogContent className="max-w-xl">
      <DialogHeader>
        <DialogTitle>
          {savedProject ? t('projects.createModal.editTitle') : t('projects.createModal.createTitle')}
        </DialogTitle>
        <DialogDescription className="sr-only">{t('projects.createModal.subtitle')}</DialogDescription>
      </DialogHeader>

      <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
        {savedProject ? (
          <Input
            label={t('projects.createModal.nameLabel')}
            required
            maxLength={PROJECT_NAME_MAX_LENGTH}
            placeholder={t('projects.createModal.namePlaceholder')}
            error={fieldError(errors.name)}
            {...register('name')}
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label={t('projects.createModal.nameLabel')}
              required
              maxLength={PROJECT_NAME_MAX_LENGTH}
              placeholder={t('projects.createModal.namePlaceholder')}
              error={fieldError(errors.name)}
              {...register('name')}
            />
            <Input
              label={t('projects.createModal.codeLabel')}
              maxLength={PROJECT_CODE_MAX_LENGTH}
              placeholder={t('projects.createModal.codePlaceholder')}
              className="font-mono"
              error={fieldError(errors.code)}
              {...register('code')}
            />
          </div>
        )}

        <FormSelect control={control} name="status" label={t('table.status')} options={statusOptions} />

        <Controller
          control={control}
          name="thumbnailUrl"
          render={({ field }) => <ProjectThumbnailPicker value={field.value} onChange={field.onChange} image={image} />}
        />

        <Textarea
          enableSymbols
          label={t('projects.createModal.descriptionLabel')}
          maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
          rows={3}
          placeholder={t('projects.createModal.descriptionPlaceholder')}
          className="resize-none"
          error={fieldError(errors.description)}
          {...register('description')}
        />

        <FormErrorAlert message={errors.root?.server?.message} className="p-2.5 text-xs" />

        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t('projects.createModal.cancel')}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? t('projects.createModal.saving')
              : savedProject
                ? t('projects.createModal.submitUpdate')
                : t('projects.createModal.submitCreate')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
