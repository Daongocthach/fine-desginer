import { useTranslation } from 'react-i18next'
import { LoginForm } from '@/features/auth/components/LoginForm'
import { LoginHealthPanel } from '@/features/system/components/health/LoginHealthPanel'
import { AuthLayout } from '@/layouts/AuthLayout'

export default function LoginPage() {
  const { t } = useTranslation()
  return (
    <AuthLayout title={t('auth.signInTitle')} subtitle={t('auth.signInSubtitle')} below={<LoginHealthPanel />}>
      <LoginForm />
    </AuthLayout>
  )
}
