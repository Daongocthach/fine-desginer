import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Check, Plus } from 'lucide-react'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Dialog } from '@/common/components/ui/dialog'
import { CharCount, FormDialogContent } from '@/common/components/ui/form-dialog'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { Textarea } from '@/common/components/ui/textarea'
import { getErrorMessage } from '@/services/api'
import { PROJECT_DESCRIPTION_MAX_LENGTH, PROJECT_NAME_MAX_LENGTH } from '../constants'
import { useProjectImageSelection } from '../hooks/useProjectImageSelection'
import { useCreateProject, useUpdateProject, useUploadProjectThumbnail } from '../hooks/useProjects'
import { projectSchema, type ProjectFormValues } from '../schemas'
import type { Project } from '../types'
import { toCreateProjectPayload, toProjectFormValues, toUpdateProjectPayload } from '../utils/project.mapper'
import { ProjectIconPicker } from './form/ProjectIconPicker'

interface ProjectFormDialogProps {
  open: boolean
  /** Project being edited; null to create one. */
  project: Project | null
  onClose: () => void
}

export function ProjectFormDialog({ open, project, onClose }: ProjectFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && <ProjectForm key={project?.id ?? 'new'} project={project} onClose={onClose} />}
    </Dialog>
  )
}

function ProjectForm({ project, onClose }: Omit<ProjectFormDialogProps, 'open'>) {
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
    defaultValues: toProjectFormValues(project),
  })
  const [name, description] = useWatch({ control, name: ['name', 'description'] })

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

  const editing = Boolean(savedProject)

  return (
    <FormDialogContent
      title={editing ? t('projects.createModal.editTitle') : t('projects.createModal.createTitle')}
      description={t('projects.createModal.subtitle')}
      onSubmit={(event) => void onSubmit(event)}
      footer={
        <>
          <Button type="button" variant="outline" size="lg" onClick={onClose} disabled={isSubmitting}>
            {t('projects.createModal.cancel')}
          </Button>
          <Button type="submit" size="lg" disabled={isSubmitting}>
            {isSubmitting ? null : editing ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
            {isSubmitting
              ? t('projects.createModal.saving')
              : editing
                ? t('projects.createModal.submitUpdate')
                : t('projects.createModal.submitCreate')}
          </Button>
        </>
      }
    >
      <Input
        label={t('projects.createModal.nameLabel')}
        required
        maxLength={PROJECT_NAME_MAX_LENGTH}
        placeholder={t('projects.createModal.namePlaceholder')}
        className="h-11"
        hint={<CharCount value={name} max={PROJECT_NAME_MAX_LENGTH} />}
        error={fieldError(errors.name)}
        {...register('name')}
      />

      <Controller
        control={control}
        name="thumbnailUrl"
        render={({ field }) => <ProjectIconPicker value={field.value} onChange={field.onChange} image={image} />}
      />

      <Textarea
        enableSymbols
        label={
          <>
            {t('projects.createModal.descriptionLabel')}{' '}
            <span className="font-normal text-muted-foreground">({t('projects.createModal.optional')})</span>
          </>
        }
        maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
        rows={4}
        placeholder={t('projects.createModal.descriptionPlaceholder')}
        className="resize-none"
        hint={<CharCount value={description} max={PROJECT_DESCRIPTION_MAX_LENGTH} />}
        error={fieldError(errors.description)}
        {...register('description')}
      />

      <FormErrorAlert message={errors.root?.server?.message} className="p-2.5 text-xs" />
    </FormDialogContent>
  )
}
