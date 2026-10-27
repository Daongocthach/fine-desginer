import { useForm } from 'react-hook-form'
import { useQuery } from '@tanstack/react-query'
import { getAuthOptions } from '../services/auth.service'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Lock, User } from 'lucide-react'
import { useFieldError } from '@/common/components/form'
import { ROUTES } from '@/constants/routes'
import { getErrorMessage } from '@/services/api'
import { useLogin } from '../hooks/useLogin'
import { useRedirectAfterAuth } from '../hooks/useRedirectAfterAuth'
import { loginSchema, PASSWORD_MAX_LENGTH, USERNAME_MAX_LENGTH, type LoginFormValues } from '../schemas'
import { AuthTextField } from './AuthTextField'
import { Button } from '@/common/components/ui/button'

export function LoginForm() {
  const { t } = useTranslation()
  const login = useLogin()
  const redirectAfterAuth = useRedirectAfterAuth()
  const fieldError = useFieldError()
  // The register link is hidden when the server does not allow self-registration.
  const options = useQuery({
    queryKey: ['auth', 'options'],
    queryFn: ({ signal }) => getAuthOptions(signal),
    staleTime: 60_000,
  })
  const registrationOpen = options.data?.allowRegistration === true
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await login(values)
      redirectAfterAuth()
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('auth.loginFailed')) })
    }
  })

  return (
    <form className="login-form" onSubmit={(event) => void onSubmit(event)} noValidate>
      <AuthTextField
        id="login-username"
        label={t('auth.username')}
        icon={User}
        placeholder={t('auth.enterUsername')}
        autoComplete="username"
        maxLength={USERNAME_MAX_LENGTH}
        aria-required="true"
        error={fieldError(errors.username)}
        {...register('username')}
      />
      <AuthTextField
        id="login-password"
        label={t('auth.password')}
        icon={Lock}
        type="password"
        revealable
        placeholder={t('auth.enterPassword')}
        autoComplete="current-password"
        maxLength={PASSWORD_MAX_LENGTH}
        aria-required="true"
        error={fieldError(errors.password)}
        {...register('password')}
      />

      {errors.root?.server?.message && (
        <p className="login-error-alert" role="alert">
          {errors.root.server.message}
        </p>
      )}

      <Button className="login-submit-btn" disabled={isSubmitting} type="submit">
        {isSubmitting ? t('auth.signingIn') : t('auth.signIn')}
      </Button>

      {registrationOpen && (
        <div className="login-card-footer">
          <span>{t('auth.noAccount')}</span>
          <Link to={ROUTES.register} className="login-create-link">
            {t('auth.createAccount')}
          </Link>
        </div>
      )}
    </form>
  )
}
