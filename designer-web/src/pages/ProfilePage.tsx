import { useTranslation } from 'react-i18next'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/common/components/ui/tabs'
import { ChangePasswordForm } from '@/features/auth/components/ChangePasswordForm'
import { ProfileForm } from '@/features/auth/components/ProfileForm'
import { DashboardLayout } from '@/layouts/DashboardLayout'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'

const TRIGGER_CLASS =
  '-mb-px h-10 border-b-2 border-transparent text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-foreground'

export default function ProfilePage() {
  const { t } = useTranslation()
  const user = useAuthStore(selectCurrentUser)

  return (
    <DashboardLayout title={t('profile.title')} breadcrumb={t('profile.breadcrumb')}>
      <Tabs defaultValue="account" className="w-full gap-6">
        <TabsList aria-label={t('profile.title')} className="gap-5 border-b border-border">
          <TabsTrigger value="account" className={TRIGGER_CLASS}>
            {t('profile.accountInfo')}
          </TabsTrigger>
          <TabsTrigger value="password" className={TRIGGER_CLASS}>
            {t('profile.changePassword')}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="account">
          {/* Keyed by user so the form starts from the signed-in account after a session change. */}
          {user && <ProfileForm key={user.id} user={user} />}
        </TabsContent>
        <TabsContent value="password">
          <ChangePasswordForm />
        </TabsContent>
      </Tabs>
    </DashboardLayout>
  )
}
