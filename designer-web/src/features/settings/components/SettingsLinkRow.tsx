import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { SETTINGS_INTERACTIVE_ROW_CLASS } from '../constants/settings.constants'
import { SettingsRowChevron, SettingsRowContent, type SettingsRowTone } from './SettingsRow'

/** Settings that open a page of their own. */
export type SettingsLinkKey = 'helpCenter' | 'feedback' | 'terms' | 'privacy' | 'deviceInfo' | 'accessTokens'

interface SettingsLinkRowProps {
  settingKey: SettingsLinkKey
  to: string
  icon: LucideIcon
  tone?: SettingsRowTone
  /** Replaces the default description, e.g. with a live value. */
  description?: string
}

export function SettingsLinkRow({ settingKey, to, icon, tone, description }: SettingsLinkRowProps) {
  const { t } = useTranslation()

  return (
    <li>
      <Button asChild variant="ghost" className={SETTINGS_INTERACTIVE_ROW_CLASS}>
        <Link to={to}>
          <SettingsRowContent
            icon={icon}
            tone={tone}
            title={t(`settings.${settingKey}.title`)}
            description={description || t(`settings.${settingKey}.description`)}
            trailing={<SettingsRowChevron />}
          />
        </Link>
      </Button>
    </li>
  )
}
