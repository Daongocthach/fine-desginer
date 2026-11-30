import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CircleAlert } from 'lucide-react'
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
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { AuthSubmitButton } from './AuthSubmitButton'
import { AuthTextField } from './AuthTextField'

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
    <form onSubmit={(event) => void onSubmit(event)} noValidate>
      <fieldset disabled={isSubmitting} className="space-y-4">
        {errors.root?.server?.message && (
          <Alert variant="destructive" className="text-pj-body">
            <CircleAlert aria-hidden="true" />
            <AlertDescription>{errors.root.server.message}</AlertDescription>
          </Alert>
        )}
        <AuthTextField
          id="register-displayName"
          label={t('auth.fullName')}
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
          type="password"
          revealable
          placeholder={t('auth.enterConfirmPassword')}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          aria-required="true"
          error={fieldError(errors.confirmPassword)}
          {...register('confirmPassword')}
        />

        <AuthSubmitButton
          pending={isSubmitting}
          label={t('auth.createAccount')}
          pendingLabel={t('auth.creatingAccount')}
        />
      </fieldset>

      <p className="mt-5 text-center text-pj-body text-muted-foreground">
        {t('auth.hasAccount')}{' '}
        <Link to={ROUTES.login} className="font-medium text-primary hover:underline">
          {t('auth.signIn')}
        </Link>
      </p>
    </form>
  )
}
