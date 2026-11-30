import { useTranslation } from 'react-i18next'
import { RegisterForm } from '@/features/auth/components/RegisterForm'
import { AuthLayout } from '@/layouts/AuthLayout'

export default function RegisterPage() {
  const { t } = useTranslation()
  return (
    <AuthLayout title={t('auth.signUpTitle')} subtitle={t('auth.signUpSubtitle')}>
      <RegisterForm />
    </AuthLayout>
  )
}
