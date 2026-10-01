import { useTranslation } from 'react-i18next'
import { ChangePasswordForm } from '@/features/auth/components/ChangePasswordForm'
import { ProfileForm } from '@/features/auth/components/ProfileForm'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'

export default function ProfilePage() {
  const { t } = useTranslation()
  const user = useAuthStore(selectCurrentUser)

  return (
    <DashboardLayout title={t('profile.title')} breadcrumb={t('profile.breadcrumb')}>
      <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1fr_0.85fr]">
        {/* Keyed by user so the form starts from the signed-in account after a session change. */}
        {user && <ProfileForm key={user.id} user={user} />}
        <ChangePasswordForm />
      </div>
    </DashboardLayout>
  )
}
