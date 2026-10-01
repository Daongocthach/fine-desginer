import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { KeyRound } from 'lucide-react'
import { SuccessNotice } from '@/common/components/feedback'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { getErrorMessage } from '@/services/api'
import { useChangePassword } from '../hooks/useChangePassword'
import { changePasswordSchema, PASSWORD_MAX_LENGTH, type ChangePasswordFormValues } from '../schemas'
import { toChangePasswordPayload } from '../utils/auth.mapper'

const EMPTY_VALUES: ChangePasswordFormValues = { currentPassword: '', newPassword: '', confirmPassword: '' }

export function ChangePasswordForm() {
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
  ) => (
    <Input
      label={label}
      startIcon={<KeyRound size={16} />}
      required
      type="password"
      maxLength={PASSWORD_MAX_LENGTH}
      autoComplete={autoComplete}
      error={fieldError(errors[name])}
      {...register(name)}
    />
  )

  return (
    <form
      onSubmit={(event) => void onSubmit(event)}
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#0b1424]"
      noValidate
    >
      <div>
        <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
          <KeyRound size={18} aria-hidden="true" /> {t('profile.changePassword')}
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('profile.passwordMinLength')}</p>
      </div>
      {saved && <SuccessNotice message={t('profile.passwordSuccess')} />}
      <FormErrorAlert message={errors.root?.server?.message} />
      {passwordField('currentPassword', t('profile.currentPassword'), 'current-password')}
      {passwordField('newPassword', t('profile.newPassword'), 'new-password')}
      {passwordField('confirmPassword', t('profile.confirmPassword'), 'new-password')}
      <Button type="submit" disabled={isSubmitting}>
        <KeyRound size={16} /> {isSubmitting ? t('profile.saving') : t('profile.submitChangePassword')}
      </Button>
    </form>
  )
}
