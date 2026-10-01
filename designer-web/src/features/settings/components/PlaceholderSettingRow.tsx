import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { SETTINGS_INTERACTIVE_ROW_CLASS } from '../constants/settings.constants'
import { SettingsRowChevron, SettingsRowContent, type SettingsRowTone } from './SettingsRow'

/** Settings that only have a UI so far; choosing one says the feature is under construction. */
export type PlaceholderSettingKey = 'developerMode' | 'connectionUrls'

interface PlaceholderSettingRowProps {
  settingKey: PlaceholderSettingKey
  icon: LucideIcon
  tone?: SettingsRowTone
}

export function PlaceholderSettingRow({ settingKey, icon, tone }: PlaceholderSettingRowProps) {
  const { t } = useTranslation()
  const title = t(`settings.${settingKey}.title`)

  return (
    <li>
      <Button
        type="button"
        variant="ghost"
        className={SETTINGS_INTERACTIVE_ROW_CLASS}
        onClick={() => toast.info(title, { description: t('common.underConstruction') })}
      >
        <SettingsRowContent
          icon={icon}
          tone={tone}
          title={title}
          description={t(`settings.${settingKey}.description`)}
          trailing={<SettingsRowChevron />}
        />
      </Button>
    </li>
  )
}
