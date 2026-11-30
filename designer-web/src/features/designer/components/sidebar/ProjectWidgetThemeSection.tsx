import { Controller, useWatch, type Control } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useFieldError } from '@/common/components/form'
import { ColorInput } from '@/common/components/ui/color-input'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import type { ProjectSettingsFormValues } from '@/features/projects/schemas'
import {
  BUILTIN_HMI_RADIUS,
  BUILTIN_HMI_THEME,
  EDITABLE_HMI_THEME_TOKENS,
} from '@/features/widgets/constants/hmi-theme.constants'
import { INSPECTOR_FONT_FAMILIES } from '../../constants/inspector.constants'

const DEFAULT_FONT = '__default'

/**
 * Project widget theme: font, corner radius and the colours widgets draw when
 * they set none. Colours are kept per mode; the fields edit the mode selected above.
 */
export function ProjectWidgetThemeSection({ control }: { control: Control<ProjectSettingsFormValues> }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const mode = useWatch({ control, name: 'screenTheme' }) === 'dark' ? 'dark' : 'light'
  const fontFamily = useWatch({ control, name: 'hmiTheme.fontFamily' })
  const customFont = Boolean(fontFamily) && !INSPECTOR_FONT_FAMILIES.some((font) => font.value === fontFamily)

  return (
    <section aria-labelledby="project-widget-theme-title" className="space-y-3 border-t border-border pt-4">
      <div className="space-y-1">
        <h3 id="project-widget-theme-title" className="text-xs font-semibold">
          {t('designer.projectSettings.widgetThemeSection')}
        </h3>
        <p className="text-2xs text-muted-foreground">{t('designer.projectSettings.widgetThemeHint')}</p>
      </div>
      <Controller
        control={control}
        name="hmiTheme.fontFamily"
        render={({ field }) => (
          <Select
            value={field.value || DEFAULT_FONT}
            onValueChange={(next) => field.onChange(next === DEFAULT_FONT ? '' : next)}
          >
            <SelectTrigger label={t('designer.projectSettings.widgetFontLabel')} className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="text-xs">
              {INSPECTOR_FONT_FAMILIES.map((font) => (
                <SelectItem
                  key={font.value || DEFAULT_FONT}
                  value={font.value || DEFAULT_FONT}
                  style={font.value ? { fontFamily: font.value } : undefined}
                >
                  {font.value ? font.label : t('designer.projectSettings.widgetFontDefault')}
                </SelectItem>
              ))}
              {customFont && <SelectItem value={fontFamily}>{fontFamily}</SelectItem>}
            </SelectContent>
          </Select>
        )}
      />
      <Controller
        control={control}
        name="hmiTheme.radius"
        render={({ field, fieldState }) => (
          <Input
            {...field}
            type="number"
            min={0}
            max={64}
            label={t('designer.projectSettings.widgetRadiusLabel')}
            placeholder={String(BUILTIN_HMI_RADIUS)}
            className="h-8 text-xs tabular-nums"
            error={fieldError(fieldState.error)}
          />
        )}
      />
      <p className="text-2xs font-medium text-muted-foreground">
        {t('designer.projectSettings.widgetColorsFor', {
          mode: t(mode === 'dark' ? 'designerHeader.themeDark' : 'designerHeader.themeLight'),
        })}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {EDITABLE_HMI_THEME_TOKENS.map((token) => (
          <Controller
            key={`${mode}.${token}`}
            control={control}
            name={`hmiTheme.${mode}.${token}`}
            render={({ field: { value, onChange, ref }, fieldState }) => (
              <ColorInput
                ref={ref}
                label={t(`designer.projectSettings.widgetTokens.${token}`)}
                value={value ?? ''}
                onValueChange={onChange}
                placeholder={BUILTIN_HMI_THEME[mode][token]}
                fallbackColor={BUILTIN_HMI_THEME[mode][token]}
                pickerAriaLabel={t(`designer.projectSettings.widgetTokens.${token}`)}
                className="h-8 text-xs"
                error={fieldError(fieldState.error)}
              />
            )}
          />
        ))}
      </div>
    </section>
  )
}
