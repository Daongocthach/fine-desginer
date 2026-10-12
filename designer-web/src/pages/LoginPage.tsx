import { useTranslation } from 'react-i18next'
import { LoginForm } from '@/features/auth/components/LoginForm'
import { LoginHealthPanel } from '@/features/system/components/health/LoginHealthPanel'
import { AuthLayout } from '@/layouts/AuthLayout'

export default function LoginPage() {
  const { t } = useTranslation()
  return (
    <AuthLayout heading={t('auth.signInTitle')}>
      <LoginForm />
      <LoginHealthPanel />
    </AuthLayout>
  )
}
