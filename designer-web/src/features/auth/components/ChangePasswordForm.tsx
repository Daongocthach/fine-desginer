import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { SuccessNotice } from '@/common/components/feedback'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { getErrorMessage } from '@/services/api'
import { cn } from '@/utils/cn'
import { useChangePassword } from '../hooks/useChangePassword'
import { changePasswordSchema, PASSWORD_MAX_LENGTH, type ChangePasswordFormValues } from '../schemas'
import { toChangePasswordPayload } from '../utils/auth.mapper'

const EMPTY_VALUES: ChangePasswordFormValues = { currentPassword: '', newPassword: '', confirmPassword: '' }

export function ChangePasswordForm({ className }: { className?: string }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const changePassword = useChangePassword()
  const [saved, setSaved] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY_VALUES,
  })

  const onSubmit = handleSubmit(async (values) => {
    setSaved(false)
    try {
      await changePassword.mutateAsync(toChangePasswordPayload(values))
      reset(EMPTY_VALUES)
      setSaved(true)
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('profile.passwordError')) })
    }
  })

  const passwordField = (
    name: keyof ChangePasswordFormValues,
    label: string,
    autoComplete: 'current-password' | 'new-password',
    hint?: string,
  ) => (
    <Input
      label={label}
      hint={hint}
      required
      type="password"
      maxLength={PASSWORD_MAX_LENGTH}
      autoComplete={autoComplete}
      error={fieldError(errors[name])}
      {...register(name)}
    />
  )

  return (
    <form onSubmit={(event) => void onSubmit(event)} className={cn('max-w-md space-y-5', className)} noValidate>
      {saved && <SuccessNotice message={t('profile.passwordSuccess')} />}
      <FormErrorAlert message={errors.root?.server?.message} />
      {passwordField('currentPassword', t('profile.currentPassword'), 'current-password')}
      {passwordField('newPassword', t('profile.newPassword'), 'new-password', t('profile.passwordMinLength'))}
      {passwordField('confirmPassword', t('profile.confirmPassword'), 'new-password')}
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? t('profile.saving') : t('profile.submitChangePassword')}
      </Button>
    </form>
  )
}
