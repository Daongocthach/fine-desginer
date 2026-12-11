import { useController, type Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Label } from '@/common/components/ui/label'
import { Switch } from '@/common/components/ui/switch'
import type { ProjectSettingsFormValues } from '@/features/projects/schemas'

/**
 * Whether the simulation keeps running on the published runtime: SIMULATOR
 * tags change and 3D conveyors run without a speed tag. Off by default.
 */
export function ProjectRuntimeSimulationSection({ control }: { control: Control<ProjectSettingsFormValues> }) {
  const { t } = useTranslation()
  const { field } = useController({ control, name: 'runtimeSimulation' })

  return (
    <section aria-labelledby="project-runtime-simulation-title" className="space-y-2 border-t border-border pt-4">
      <h3 id="project-runtime-simulation-title" className="text-xs font-semibold">
        {t('designer.projectSettings.runtimeSimulationSection')}
      </h3>
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor="project-runtime-simulation" className="text-xs font-normal">
          {t('designer.projectSettings.runtimeSimulationLabel')}
        </Label>
        <Switch
          id="project-runtime-simulation"
          size="sm"
          checked={field.value}
          onCheckedChange={field.onChange}
          onBlur={field.onBlur}
        />
      </div>
      <p className="text-xs text-muted-foreground">{t('designer.projectSettings.runtimeSimulationHint')}</p>
    </section>
  )
}
