import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Label } from '@/common/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { Switch } from '@/common/components/ui/switch'
import { SUPPORTED_LANGUAGES } from '@/i18n/config'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { SettingsCard, SettingsItem } from './SettingsCard'

/** Interface language and dark mode. */
export function PreferencesCard() {
  const { t, i18n } = useTranslation()
  const languageId = useId()
  const darkId = useId()
  const isDark = useThemeStore(selectResolvedTheme) === 'dark'
  const setTheme = useThemeStore((state) => state.setTheme)
  const currentLanguage =
    SUPPORTED_LANGUAGES.find((lang) => i18n.language?.startsWith(lang.code)) ?? SUPPORTED_LANGUAGES[0]

  return (
    <SettingsCard title={t('settings.preferences')}>
      <SettingsItem
        title={
          <Label htmlFor={languageId} className="text-pj-body font-medium">
            {t('settings.language.title')}
          </Label>
        }
        description={t('settings.language.description')}
      >
        <Select value={currentLanguage.code} onValueChange={(code) => void i18n.changeLanguage(code)}>
          <SelectTrigger id={languageId} className="h-9 w-[200px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {SUPPORTED_LANGUAGES.map((lang) => (
              <SelectItem key={lang.code} value={lang.code}>
                <span lang={lang.code}>{lang.label}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </SettingsItem>
      <SettingsItem
        title={
          <Label htmlFor={darkId} className="text-pj-body font-medium">
            {t('settings.darkMode.title')}
          </Label>
        }
        description={t('settings.darkMode.description')}
      >
        <Switch id={darkId} checked={isDark} onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')} />
      </SettingsItem>
    </SettingsCard>
  )
}
