import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { AtSign, Save, ShieldCheck, User as UserIcon } from 'lucide-react'
import { SuccessNotice } from '@/common/components/feedback'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { getErrorMessage } from '@/services/api'
import type { User } from '@/types/user.types'
import { getRoleLabel } from '@/utils/role-label'
import { useUpdateProfile } from '../hooks/useUpdateProfile'
import { DISPLAY_NAME_MAX_LENGTH, profileSchema, type ProfileFormValues } from '../schemas'

const cardClassName =
  'space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#0b1424]'

/** Display name of the signed-in user; the username and role are read-only. */
export function ProfileForm({ user }: { user: User }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const updateProfile = useUpdateProfile()
  const [saved, setSaved] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { displayName: user.displayName },
  })

  const onSubmit = handleSubmit(async (values) => {
    setSaved(false)
    try {
      const updated = await updateProfile.mutateAsync(values)
      reset({ displayName: updated.displayName })
      setSaved(true)
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('profile.profileError')) })
    }
  })

  return (
    <form onSubmit={(event) => void onSubmit(event)} className={cardClassName} noValidate>
      <div>
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('profile.accountInfo')}</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t('profile.accountInfoSubtitle')}</p>
      </div>
      {saved && <SuccessNotice message={t('profile.profileSuccess')} />}
      <FormErrorAlert message={errors.root?.server?.message} />
      <Input
        label={t('profile.fullName')}
        startIcon={<UserIcon size={16} />}
        required
        maxLength={DISPLAY_NAME_MAX_LENGTH}
        error={fieldError(errors.displayName)}
        {...register('displayName')}
      />
      <Input
        label={t('profile.username')}
        startIcon={<AtSign size={16} />}
        hint={t('profile.usernameImmutable')}
        type="text"
        value={user.username}
        autoComplete="username"
        disabled
        readOnly
        className="cursor-not-allowed select-none"
      />
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-[#070d18]">
        <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>{t('profile.role')}</span>
        </div>
        <strong className="mt-2 block text-blue-600 dark:text-blue-400">{getRoleLabel(t, user.role)}</strong>
        <span className="mt-1 block text-xs text-slate-500">{t('profile.roleAssignedByAdmin')}</span>
      </div>
      <Button type="submit" disabled={isSubmitting}>
        <Save size={16} /> {isSubmitting ? t('profile.saving') : t('profile.saveProfile')}
      </Button>
    </form>
  )
}
