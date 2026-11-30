import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { Input } from '@/common/components/ui/input'
import { Textarea } from '@/common/components/ui/textarea'
import { ROUTES } from '@/constants/routes'
import {
  newProjectSchema,
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  projectEntryPath,
  useCreateProject,
  type NewProjectFormValues,
} from '@/features/projects'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { getErrorMessage } from '@/services/api'

/** Creates a project from a name and description, then opens it. */
export default function NewProjectPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const fieldError = useFieldError()
  const createProject = useCreateProject()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<NewProjectFormValues>({
    resolver: zodResolver(newProjectSchema),
    defaultValues: { name: '', description: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      const project = await createProject.mutateAsync(values)
      navigate(projectEntryPath(project), { replace: true })
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('projects.toast.saveFailed')) })
    }
  })

  return (
    <DashboardLayout title={t('projects.createModal.createTitle')} breadcrumb={t('projects.newPage.breadcrumb')}>
      <Card className="mx-auto max-w-2xl p-6">
        <form onSubmit={(event) => void onSubmit(event)} noValidate className="space-y-5">
          <FormErrorAlert message={errors.root?.server?.message} />
          <Input
            label={t('projects.createModal.nameLabel')}
            required
            maxLength={PROJECT_NAME_MAX_LENGTH}
            error={fieldError(errors.name)}
            {...register('name')}
          />
          <Textarea
            enableSymbols
            label={t('projects.createModal.descriptionLabel')}
            rows={4}
            maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
            className="resize-none"
            error={fieldError(errors.description)}
            {...register('description')}
          />
          <div className="flex justify-between border-t border-border pt-4">
            <Button asChild variant="outline">
              <Link to={ROUTES.projects}>
                <ArrowLeft size={16} /> {t('common.back')}
              </Link>
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              <Plus size={16} aria-hidden="true" />
              {isSubmitting ? t('projects.createModal.saving') : t('projects.createModal.submitCreate')}
            </Button>
          </div>
        </form>
      </Card>
    </DashboardLayout>
  )
}
