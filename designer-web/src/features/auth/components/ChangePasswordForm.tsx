import { KeyRound } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { getErrorMessage } from '@/services/api'
import { useChangePassword } from '../hooks/useChangePassword'
import { changePasswordSchema, PASSWORD_MAX_LENGTH, type ChangePasswordFormValues } from '../schemas'
import { toChangePasswordPayload } from '../utils/auth.mapper'
import { PasswordField } from './PasswordField'
import { PasswordStrength } from './PasswordStrength'

const EMPTY_VALUES: ChangePasswordFormValues = { currentPassword: '', newPassword: '', confirmPassword: '' }

interface ChangePasswordFormProps {
  onCancel: () => void
  onSuccess: () => void
}

/** Body and footer of the change-password dialog. */
export function ChangePasswordForm({ onCancel, onSuccess }: ChangePasswordFormProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const changePassword = useChangePassword()
  const {
    register,
    handleSubmit,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY_VALUES,
  })
  const newPassword = useWatch({ control, name: 'newPassword' })

  const onSubmit = handleSubmit(async (values) => {
    try {
      await changePassword.mutateAsync(toChangePasswordPayload(values))
      onSuccess()
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('profile.passwordError')) })
    }
  })

  const field = (name: keyof ChangePasswordFormValues, label: string, autoComplete: string) => (
    <PasswordField
      label={label}
      required
      maxLength={PASSWORD_MAX_LENGTH}
      autoComplete={autoComplete}
      error={fieldError(errors[name])}
      {...register(name)}
    />
  )

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate>
      <div className="space-y-4 p-5">
        <FormErrorAlert message={errors.root?.server?.message} />
        {field('currentPassword', t('profile.currentPassword'), 'current-password')}
        <div className="space-y-2">
          {field('newPassword', t('profile.newPassword'), 'new-password')}
          <PasswordStrength password={newPassword} />
          <p className="text-xs text-muted-foreground">{t('profile.passwordMinLength')}</p>
        </div>
        {field('confirmPassword', t('profile.confirmPassword'), 'new-password')}
      </div>
      <div className="flex items-center justify-end gap-3 border-t border-border bg-muted/40 px-5 py-4">
        <Button type="button" variant="outline" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          <KeyRound size={16} aria-hidden="true" />
          {isSubmitting ? t('profile.saving') : t('profile.submitChangePassword')}
        </Button>
      </div>
    </form>
  )
}
