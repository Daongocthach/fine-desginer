import { useId } from 'react'
import { Moon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Switch } from '@/common/components/ui/switch'
import { selectResolvedTheme, useThemeStore } from '@/providers/theme'
import { cn } from '@/utils/cn'
import { SETTINGS_ROW_CLASS } from '../constants/settings.constants'
import { SettingsRowContent } from './SettingsRow'

export function DarkModeSettingRow() {
  const { t } = useTranslation()
  const id = useId()
  const isDark = useThemeStore(selectResolvedTheme) === 'dark'
  const setTheme = useThemeStore((state) => state.setTheme)

  return (
    <li>
      <label
        htmlFor={id}
        className={cn(SETTINGS_ROW_CLASS, 'cursor-pointer select-none transition-colors hover:bg-accent')}
      >
        <SettingsRowContent
          icon={Moon}
          title={t('settings.darkMode.title')}
          titleId={`${id}-title`}
          trailing={
            <Switch
              id={id}
              aria-labelledby={`${id}-title`}
              checked={isDark}
              onCheckedChange={(checked) => setTheme(checked ? 'dark' : 'light')}
            />
          }
        />
      </label>
    </li>
  )
}
