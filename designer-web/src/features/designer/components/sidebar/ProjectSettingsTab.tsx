import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { FileText, LayoutGrid, Monitor, Save, Settings2, Zap } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { toast } from '@/common/components/ui/sonner'
import { Textarea } from '@/common/components/ui/textarea'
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
  const saveDisabled = isSubmitting || !isDirty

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
    <form className="flex h-full flex-col" onSubmit={(event) => void onSubmit(event)} noValidate>
      <div className="flex h-12 items-center justify-between border-b border-slate-200/80 bg-slate-50/50 px-3.5 dark:border-slate-800/80 dark:bg-[#09101d]/60">
        <div className="flex items-center gap-2">
          <Settings2 size={15} className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-white">
            {t('designer.projectSettings.title')}
          </h2>
        </div>
        <Button type="submit" size="sm" disabled={saveDisabled} className="h-7 gap-1 px-2.5 text-xs shadow-xs">
          <Save size={12} aria-hidden="true" />
          <span>{isSubmitting ? t('common.saving') : t('designer.projectSettings.save')}</span>
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3.5 pb-8 sm:pb-10 [padding-bottom:max(2rem,calc(1rem+env(safe-area-inset-bottom,0px)))]">
        <FormErrorAlert message={errors.root?.server?.message} className="p-2.5 text-xs" />

        <section className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 dark:border-slate-800/80 dark:bg-[#0c1527]/40">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <FileText size={14} className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>{t('designer.projectSettings.infoSection')}</span>
          </h3>
          <div className="space-y-2.5">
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
          </div>
        </section>

        <section className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 dark:border-slate-800/80 dark:bg-[#0c1527]/40">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
              <Monitor size={14} className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
              <span>{t('designer.projectSettings.resolutionSection')}</span>
            </h3>
            <span className="rounded bg-slate-200/70 px-1.5 py-0.2 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-400">
              {aspectRatio}:1
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
            {t('designer.projectSettings.resolutionHint')}
          </p>

          <div className="space-y-1 pt-1">
            <span className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <LayoutGrid size={11} aria-hidden="true" />
              <span>{t('designer.projectSettings.presets')}</span>
            </span>
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              {PROJECT_RESOLUTION_PRESETS.map((preset) => {
                const selected = width === preset.width && height === preset.height
                return (
                  <Button
                    key={preset.noteKey}
                    type="button"
                    variant="outline"
                    aria-pressed={selected}
                    onClick={() => applyPreset(preset.width, preset.height)}
                    className={cn(
                      'h-auto flex-col items-start gap-0 rounded-lg p-2 text-left font-normal',
                      selected
                        ? 'border-blue-500 bg-blue-50/70 shadow-xs dark:border-blue-500 dark:bg-blue-950/40'
                        : 'border-slate-200/80 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#09101d] dark:hover:border-slate-700',
                    )}
                  >
                    <span className="font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {preset.width} × {preset.height}
                    </span>
                    <span className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                      {t(`designer.projectSettings.presetNotes.${preset.noteKey}`)}
                    </span>
                  </Button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/60">
            <Input
              label={t('designer.projectSettings.widthLabel')}
              type="number"
              min={PROJECT_SCREEN_SIZE_LIMITS.minWidth}
              max={PROJECT_SCREEN_SIZE_LIMITS.max}
              className="h-8 font-mono text-xs"
              error={fieldError(errors.screenWidth)}
              {...register('screenWidth', { valueAsNumber: true })}
            />
            <Input
              label={t('designer.projectSettings.heightLabel')}
              type="number"
              min={PROJECT_SCREEN_SIZE_LIMITS.minHeight}
              max={PROJECT_SCREEN_SIZE_LIMITS.max}
              className="h-8 font-mono text-xs"
              error={fieldError(errors.screenHeight)}
              {...register('screenHeight', { valueAsNumber: true })}
            />
          </div>
        </section>

        <Button type="submit" disabled={saveDisabled} className="h-8 w-full gap-1.5 text-xs shadow-xs">
          <Save size={13} aria-hidden="true" />
          <span>{isSubmitting ? t('designer.projectSettings.savingAll') : t('designer.projectSettings.saveAll')}</span>
        </Button>

        {/* Saved on its own (not part of the settings form above). */}
        <section
          aria-labelledby="project-events-title"
          className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 dark:border-slate-800/80 dark:bg-[#0c1527]/40"
        >
          <h3
            id="project-events-title"
            className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            <Zap size={14} className="text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>{t('scripts.handlers.projectTitle')}</span>
          </h3>
          <EventHandlersPanel projectId={project.id} screenId={null} canEdit={project.accessPermission !== 'VIEW'} />
        </section>
      </div>
    </form>
  )
}
