import { Controller, useForm } from 'react-hook-form'
import { useQuery } from '@tanstack/react-query'
import { getAuthOptions } from '../services/auth.service'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CircleAlert } from 'lucide-react'
import { useFieldError } from '@/common/components/form'
import { ROUTES } from '@/constants/routes'
import { getErrorMessage } from '@/services/api'
import { useLogin } from '../hooks/useLogin'
import { useRedirectAfterAuth } from '../hooks/useRedirectAfterAuth'
import { loginSchema, PASSWORD_MAX_LENGTH, USERNAME_MAX_LENGTH, type LoginFormValues } from '../schemas'
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Checkbox } from '@/common/components/ui/checkbox'
import { Label } from '@/common/components/ui/label'
import { AuthSubmitButton } from './AuthSubmitButton'
import { AuthTextField } from './AuthTextField'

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
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '', remember: true },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await login(values)
      redirectAfterAuth()
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('auth.loginFailed')) })
    }
  })

  const serverError = errors.root?.server?.message

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate>
      <fieldset disabled={isSubmitting} className="space-y-4">
        {serverError && (
          <Alert variant="destructive" className="text-pj-body">
            <CircleAlert aria-hidden="true" />
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        )}
        <AuthTextField
          id="login-username"
          label={t('auth.username')}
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
          type="password"
          revealable
          placeholder={t('auth.enterPassword')}
          autoComplete="current-password"
          maxLength={PASSWORD_MAX_LENGTH}
          aria-required="true"
          error={fieldError(errors.password)}
          {...register('password')}
        />
        <div className="flex items-center gap-2">
          <Controller
            control={control}
            name="remember"
            render={({ field }) => (
              <Checkbox
                id="login-remember"
                ref={field.ref}
                checked={field.value === true}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                onBlur={field.onBlur}
              />
            )}
          />
          <Label htmlFor="login-remember" className="cursor-pointer text-pj-body font-normal text-foreground/85">
            {t('auth.rememberMe')}
          </Label>
        </div>
        <AuthSubmitButton pending={isSubmitting} label={t('auth.signIn')} pendingLabel={t('auth.signingIn')} />
      </fieldset>

      {registrationOpen && (
        <p className="mt-5 text-center text-pj-body text-muted-foreground">
          {t('auth.noAccount')}{' '}
          <Link to={ROUTES.register} className="font-medium text-primary hover:underline">
            {t('auth.createAccount')}
          </Link>
        </p>
      )}
    </form>
  )
}
