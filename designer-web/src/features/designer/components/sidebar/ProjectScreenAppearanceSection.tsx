import { Controller, useWatch, type Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useFieldError } from '@/common/components/form'
import { ColorInput } from '@/common/components/ui/color-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { ProjectSettingsFormValues } from '@/features/projects/schemas'
import { screenBackground } from '@/features/screens/utils/screen-theme.utils'

/** Project-wide light/dark mode and background of every screen without its own. */
export function ProjectScreenAppearanceSection({ control }: { control: Control<ProjectSettingsFormValues> }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const screenTheme = useWatch({ control, name: 'screenTheme' })
  // What an empty background shows: the selected mode's default colour.
  const themeDefault = screenBackground({ background: null, config: {} }, { screenTheme })

  return (
    <section aria-labelledby="project-screen-title" className="space-y-3 border-t border-border pt-4">
      <h3 id="project-screen-title" className="text-xs font-semibold">
        {t('designer.projectSettings.screenSection')}
      </h3>
      <Controller
        control={control}
        name="screenTheme"
        render={({ field }) => (
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger label={t('designer.projectSettings.screenThemeLabel')} className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              <SelectItem value="light">{t('designerHeader.themeLight')}</SelectItem>
              <SelectItem value="dark">{t('designerHeader.themeDark')}</SelectItem>
            </SelectContent>
          </Select>
        )}
      />
      <Controller
        control={control}
        name="screenBackground"
        render={({ field: { value, onChange, ref }, fieldState }) => (
          <ColorInput
            ref={ref}
            label={t('designer.projectSettings.screenBackgroundLabel')}
            value={value ?? ''}
            onValueChange={onChange}
            placeholder={themeDefault}
            fallbackColor={themeDefault}
            pickerAriaLabel={t('designer.projectSettings.screenBackgroundPicker')}
            className="h-8 text-xs"
            error={fieldError(fieldState.error)}
          />
        )}
      />
    </section>
  )
}
