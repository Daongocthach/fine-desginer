import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { Textarea } from '@/common/components/ui/textarea'
import { Toggle } from '@/common/components/ui/toggle'
import {
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
  PROJECT_RESOLUTION_PRESETS,
  PROJECT_SCREEN_SIZE_LIMITS,
} from '@/features/projects/constants'
import { useUpdateProject } from '@/features/projects/hooks'
import { projectSettingsSchema, type ProjectSettingsFormValues } from '@/features/projects/schemas'
import type { Project } from '@/features/projects/types'
import { toProjectSettingsPayload, toProjectSettingsValues } from '@/features/projects/utils'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { EventHandlersPanel } from '../actions/EventHandlersPanel'

export interface ProjectSettingsTabProps {
  project: Project
  onSaved: (project: Project) => void
}

/** The form starts over whenever the project changes on the server (including after saving). */
export function ProjectSettingsTab({ project, onSaved }: ProjectSettingsTabProps) {
  return <ProjectSettingsForm key={`${project.id}:${project.updatedAt}`} project={project} onSaved={onSaved} />
}

function ProjectSettingsForm({ project, onSaved }: ProjectSettingsTabProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const updateProject = useUpdateProject()
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ProjectSettingsFormValues>({
    resolver: zodResolver(projectSettingsSchema),
    defaultValues: toProjectSettingsValues(project),
  })
  const [width, height] = useWatch({ control, name: ['screenWidth', 'screenHeight'] })
  const aspectRatio = width > 0 && height > 0 ? (width / height).toFixed(2) : '-'
  // Project settings are saved by project ADMINs only (server: PATCH /projects/:id).
  const canSave = project.accessPermission === 'ADMIN'
  const saveDisabled = !canSave || isSubmitting || !isDirty

  const onSubmit = handleSubmit(async (values) => {
    try {
      const saved = await updateProject.mutateAsync({
        id: project.id,
        payload: toProjectSettingsPayload(values),
      })
      onSaved(saved)
      toast.success(t('designer.projectSettings.saved'))
    } catch (error) {
      const message = getErrorMessage(error, t('designer.projectSettings.saveFailed'))
      setError('root.server', { message })
      toast.error(message)
    }
  })

  const applyPreset = (presetWidth: number, presetHeight: number) => {
    setValue('screenWidth', presetWidth, { shouldDirty: true, shouldValidate: true })
    setValue('screenHeight', presetHeight, { shouldDirty: true, shouldValidate: true })
  }

  return (
    <form
      className="flex h-full flex-col bg-background text-xs text-foreground"
      onSubmit={(event) => void onSubmit(event)}
      noValidate
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border px-3">
        <h2 className="truncate text-sm font-semibold">{t('designer.projectSettings.title')}</h2>
        {canSave && (
          <Button type="submit" size="xs" disabled={saveDisabled}>
            {isSubmitting ? t('common.saving') : t('designer.projectSettings.save')}
          </Button>
        )}
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-3 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]">
        <FormErrorAlert message={errors.root?.server?.message} className="p-2.5 text-xs" />
        {!canSave && <p className="text-xs text-muted-foreground">{t('designer.projectSettings.adminOnly')}</p>}

        <fieldset disabled={!canSave} className="min-w-0 space-y-5">
          <section aria-labelledby="project-info-title" className="space-y-3">
            <h3 id="project-info-title" className="text-xs font-semibold">
              {t('designer.projectSettings.infoSection')}
            </h3>
            <Input
              label={t('designer.projectSettings.nameLabel')}
              required
              maxLength={PROJECT_NAME_MAX_LENGTH}
              placeholder={t('designer.projectSettings.namePlaceholder')}
              className="h-8 text-xs"
              error={fieldError(errors.name)}
              {...register('name')}
            />
            <Textarea
              enableSymbols
              label={t('designer.projectSettings.descriptionLabel')}
              maxLength={PROJECT_DESCRIPTION_MAX_LENGTH}
              placeholder={t('designer.projectSettings.descriptionPlaceholder')}
              rows={3}
              className="resize-none text-xs"
              error={fieldError(errors.description)}
              {...register('description')}
            />
          </section>

          <section aria-labelledby="project-resolution-title" className="space-y-3 border-t border-border pt-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <h3 id="project-resolution-title" className="text-xs font-semibold">
                  {t('designer.projectSettings.resolutionSection')}
                </h3>
                <span className="text-xs text-muted-foreground tabular-nums">{aspectRatio}:1</span>
              </div>
              <p className="text-xs text-muted-foreground">{t('designer.projectSettings.resolutionHint')}</p>
            </div>

            <div role="group" aria-labelledby="project-presets-title" className="space-y-1.5">
              <span id="project-presets-title" className="text-xs font-medium text-muted-foreground">
                {t('designer.projectSettings.presets')}
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {PROJECT_RESOLUTION_PRESETS.map((preset) => {
                  const selected = width === preset.width && height === preset.height
                  return (
                    <Toggle
                      key={preset.noteKey}
                      variant="outline"
                      pressed={selected}
                      onPressedChange={() => applyPreset(preset.width, preset.height)}
                      className={cn(
                        'h-auto flex-col items-start gap-0.5 bg-background px-2.5 py-2 text-left text-xs font-normal shadow-none',
                        'data-[state=on]:border-primary data-[state=on]:bg-primary/5 data-[state=on]:text-foreground data-[state=on]:hover:bg-primary/10',
                      )}
                    >
                      <span className="font-medium tabular-nums">
                        {preset.width} × {preset.height}
                      </span>
                      <span className="text-muted-foreground">
                        {t(`designer.projectSettings.presetNotes.${preset.noteKey}`)}
                      </span>
                    </Toggle>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Input
                label={t('designer.projectSettings.widthLabel')}
                type="number"
                min={PROJECT_SCREEN_SIZE_LIMITS.minWidth}
                max={PROJECT_SCREEN_SIZE_LIMITS.max}
                className="h-8 text-xs tabular-nums"
                error={fieldError(errors.screenWidth)}
                {...register('screenWidth', { valueAsNumber: true })}
              />
              <Input
                label={t('designer.projectSettings.heightLabel')}
                type="number"
                min={PROJECT_SCREEN_SIZE_LIMITS.minHeight}
                max={PROJECT_SCREEN_SIZE_LIMITS.max}
                className="h-8 text-xs tabular-nums"
                error={fieldError(errors.screenHeight)}
                {...register('screenHeight', { valueAsNumber: true })}
              />
            </div>
          </section>
        </fieldset>

        {canSave && (
          <Button type="submit" size="sm" disabled={saveDisabled} className="w-full text-xs">
            {isSubmitting ? t('designer.projectSettings.savingAll') : t('designer.projectSettings.saveAll')}
          </Button>
        )}

        {/* Saved on its own (not part of the settings form above). */}
        <section aria-labelledby="project-events-title" className="space-y-3 border-t border-border pt-4">
          <h3 id="project-events-title" className="text-xs font-semibold">
            {t('scripts.handlers.projectTitle')}
          </h3>
          <EventHandlersPanel projectId={project.id} screenId={null} canEdit={project.accessPermission !== 'VIEW'} />
        </section>
      </div>
    </form>
  )
}
