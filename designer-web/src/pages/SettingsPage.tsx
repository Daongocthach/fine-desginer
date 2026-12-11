import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LogoutConfirmDialog } from '@/features/auth/components/LogoutConfirmDialog'
import { ConnectionsCard } from '@/features/settings/components/ConnectionsCard'
import { LegalSessionCard } from '@/features/settings/components/LegalSessionCard'
import { PreferencesCard } from '@/features/settings/components/PreferencesCard'
import { SystemResourcesCard } from '@/features/settings/components/SystemResourcesCard'
import { SystemUpdateCard } from '@/features/settings/components/SystemUpdateCard'
import { DashboardLayout } from '@/layouts/DashboardLayout'

/** Settings (Stitch): live resources, connections, preferences, then help/legal and sign-out. */
export default function SettingsPage() {
  const { t } = useTranslation()
  const [showLogoutAlert, setShowLogoutAlert] = useState(false)

  return (
    <DashboardLayout title={t('settings.title')} subtitle={t('settings.subtitle')} contentClassName="md:px-8 md:py-6">
      <div className="flex w-full flex-col gap-5">
        <SystemResourcesCard />
        <SystemUpdateCard />
        <ConnectionsCard />
        <PreferencesCard />
        <LegalSessionCard onLogout={() => setShowLogoutAlert(true)} />
      </div>
      <LogoutConfirmDialog open={showLogoutAlert} onOpenChange={setShowLogoutAlert} />
    </DashboardLayout>
  )
}
