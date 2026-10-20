import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CodeXml,
  FileText,
  Info,
  KeyRound,
  LifeBuoy,
  Link2,
  LogOut,
  MessageCircleMore,
  MonitorSmartphone,
  ShieldCheck,
} from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Card } from '@/common/components/ui/card'
import { APP_VERSION } from '@/constants/app.constants'
import { ROUTES } from '@/constants/routes'
import { LogoutConfirmDialog } from '@/features/auth/components/LogoutConfirmDialog'
import { AccountSummaryCard } from '@/features/settings/components/AccountSummaryCard'
import { DarkModeSettingRow } from '@/features/settings/components/DarkModeSettingRow'
import { LanguageSettingRow } from '@/features/settings/components/LanguageSettingRow'
import { PlaceholderSettingRow } from '@/features/settings/components/PlaceholderSettingRow'
import { SettingsLinkRow } from '@/features/settings/components/SettingsLinkRow'
import { SettingsRowContent, SettingsSection } from '@/features/settings/components/SettingsRow'
import { SETTINGS_INTERACTIVE_ROW_CLASS, SETTINGS_ROW_CLASS } from '@/features/settings/constants/settings.constants'
import { useDeviceSummary } from '@/features/settings/hooks/useDeviceInfo'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { cn } from '@/utils/cn'

export default function SettingsPage() {
  const { t } = useTranslation()
  const [showLogoutAlert, setShowLogoutAlert] = useState(false)
  const deviceSummary = useDeviceSummary()

  return (
    <DashboardLayout title={t('settings.title')} breadcrumb={t('settings.breadcrumb')}>
      {/* Mobile/tablet: one column. Desktop (xl): profile across, utilities + sign-out left, support right. */}
      <div className="grid w-full max-w-2xl gap-5 sm:gap-6 xl:max-w-5xl xl:grid-cols-2 xl:grid-rows-[auto_auto_1fr] xl:items-start">
        <AccountSummaryCard className="xl:col-span-2 xl:row-start-1" />

        <SettingsSection title={t('settings.utilities')} className="xl:col-start-1 xl:row-start-2">
          <DarkModeSettingRow />
          <PlaceholderSettingRow settingKey="developerMode" icon={CodeXml} />
          <LanguageSettingRow />
          <PlaceholderSettingRow settingKey="connectionUrls" icon={Link2} />
          <SettingsLinkRow settingKey="accessTokens" to={ROUTES.accessTokens} icon={KeyRound} />
        </SettingsSection>

        <SettingsSection title={t('settings.support')} className="xl:col-start-2 xl:row-span-2 xl:row-start-2">
          <SettingsLinkRow settingKey="helpCenter" to={ROUTES.helpCenter} icon={LifeBuoy} />
          <SettingsLinkRow settingKey="feedback" to={ROUTES.feedback} icon={MessageCircleMore} tone="warning" />
          <SettingsLinkRow settingKey="terms" to={ROUTES.terms} icon={FileText} />
          <SettingsLinkRow settingKey="privacy" to={ROUTES.privacy} icon={ShieldCheck} />
          <SettingsLinkRow
            settingKey="deviceInfo"
            to={ROUTES.deviceInfo}
            icon={MonitorSmartphone}
            description={deviceSummary}
          />
          <li className={SETTINGS_ROW_CLASS}>
            <SettingsRowContent
              icon={Info}
              title={t('settings.version.title')}
              description={t('settings.version.description')}
              trailing={
                <span className="shrink-0 text-sm font-medium tabular-nums text-muted-foreground">{APP_VERSION}</span>
              }
            />
          </li>
        </SettingsSection>

        <Card className="min-w-0 overflow-hidden xl:col-start-1 xl:row-start-3">
          <Button
            type="button"
            variant="ghost"
            className={cn(SETTINGS_INTERACTIVE_ROW_CLASS, 'hover:bg-destructive/5')}
            onClick={() => setShowLogoutAlert(true)}
          >
            <SettingsRowContent
              icon={LogOut}
              tone="destructive"
              title={t('settings.logout.title')}
              description={t('settings.logout.description')}
            />
          </Button>
        </Card>
      </div>

      <LogoutConfirmDialog open={showLogoutAlert} onOpenChange={setShowLogoutAlert} />
    </DashboardLayout>
  )
}
