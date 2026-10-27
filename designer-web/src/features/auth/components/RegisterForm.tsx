import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Lock, User } from 'lucide-react'
import { useFieldError } from '@/common/components/form'
import { ROUTES } from '@/constants/routes'
import { getErrorMessage } from '@/services/api'
import { useRedirectAfterAuth } from '../hooks/useRedirectAfterAuth'
import { useRegister } from '../hooks/useRegister'
import {
  DISPLAY_NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  registerSchema,
  USERNAME_MAX_LENGTH,
  type RegisterFormValues,
} from '../schemas'
import { toRegisterPayload } from '../utils/auth.mapper'
import { AuthTextField } from './AuthTextField'
import { Button } from '@/common/components/ui/button'

export function RegisterForm() {
  const { t } = useTranslation()
  const registerAccount = useRegister()
  const redirectAfterAuth = useRedirectAfterAuth()
  const fieldError = useFieldError()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { displayName: '', username: '', password: '', confirmPassword: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await registerAccount(toRegisterPayload(values))
      redirectAfterAuth()
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('auth.registerFailed')) })
    }
  })

  return (
    <form className="login-form" onSubmit={(event) => void onSubmit(event)} noValidate>
      <AuthTextField
        id="register-displayName"
        label={t('auth.fullName')}
        icon={User}
        placeholder={t('auth.enterFullName')}
        autoComplete="name"
        maxLength={DISPLAY_NAME_MAX_LENGTH}
        aria-required="true"
        error={fieldError(errors.displayName)}
        {...register('displayName')}
      />
      <AuthTextField
        id="register-username"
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
        id="register-password"
        label={t('auth.password')}
        icon={Lock}
        type="password"
        revealable
        placeholder={t('auth.enterPassword')}
        autoComplete="new-password"
        maxLength={PASSWORD_MAX_LENGTH}
        aria-required="true"
        error={fieldError(errors.password)}
        {...register('password')}
      />
      <AuthTextField
        id="register-confirm-password"
        label={t('auth.confirmPassword')}
        icon={Lock}
        type="password"
        revealable
        placeholder={t('auth.enterConfirmPassword')}
        autoComplete="new-password"
        maxLength={PASSWORD_MAX_LENGTH}
        aria-required="true"
        error={fieldError(errors.confirmPassword)}
        {...register('confirmPassword')}
      />

      {errors.root?.server?.message && (
        <p className="login-error-alert" role="alert">
          {errors.root.server.message}
        </p>
      )}

      <Button className="login-submit-btn" disabled={isSubmitting} type="submit">
        {isSubmitting ? t('auth.creatingAccount') : t('auth.createAccount')}
      </Button>

      <div className="login-card-footer">
        <span>{t('auth.hasAccount')}</span>
        <Link to={ROUTES.login} className="login-create-link">
          {t('auth.signIn')}
        </Link>
      </div>
    </form>
  )
}
