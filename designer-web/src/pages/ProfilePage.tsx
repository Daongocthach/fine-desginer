import { useTranslation } from 'react-i18next'
import { AccountDangerZoneCard } from '@/features/auth/components/AccountDangerZoneCard'
import { AccountHeaderCard } from '@/features/auth/components/AccountHeaderCard'
import { AccountSecurityCard } from '@/features/auth/components/AccountSecurityCard'
import { ProfileForm } from '@/features/auth/components/ProfileForm'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'

/** Account page (Stitch): profile header, account information, security, danger zone. */
export default function ProfilePage() {
  const { t } = useTranslation()
  const user = useAuthStore(selectCurrentUser)

  return (
    <DashboardLayout title={t('profile.title')} subtitle={t('profile.subtitle')} contentClassName="md:px-8 md:py-6">
      {user && (
        <div className="flex w-full flex-col gap-5">
          <AccountHeaderCard user={user} />
          {/* Keyed by user so the form starts from the signed-in account after a session change. */}
          <ProfileForm key={user.id} user={user} />
          <AccountSecurityCard />
          <AccountDangerZoneCard user={user} />
        </div>
      )}
    </DashboardLayout>
  )
}
