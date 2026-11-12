import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { SuccessNotice } from '@/common/components/feedback'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { getErrorMessage } from '@/services/api'
import type { User } from '@/types/user.types'
import { cn } from '@/utils/cn'
import { getRoleLabel } from '@/utils/role-label'
import { useUpdateProfile } from '../hooks/useUpdateProfile'
import { DISPLAY_NAME_MAX_LENGTH, profileSchema, type ProfileFormValues } from '../schemas'

/** Display name of the signed-in user; the username and role are read-only. */
export function ProfileForm({ user, className }: { user: User; className?: string }) {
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
    <form onSubmit={(event) => void onSubmit(event)} className={cn('max-w-md space-y-5', className)} noValidate>
      {saved && <SuccessNotice message={t('profile.profileSuccess')} />}
      <FormErrorAlert message={errors.root?.server?.message} />
      <Input
        label={t('profile.fullName')}
        required
        maxLength={DISPLAY_NAME_MAX_LENGTH}
        error={fieldError(errors.displayName)}
        {...register('displayName')}
      />
      <Input
        label={t('profile.username')}
        hint={t('profile.usernameImmutable')}
        type="text"
        value={user.username}
        autoComplete="username"
        disabled
        readOnly
      />
      <Input
        label={t('profile.role')}
        hint={t('profile.roleAssignedByAdmin')}
        type="text"
        value={getRoleLabel(t, user.role)}
        disabled
        readOnly
      />
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? t('profile.saving') : t('profile.saveProfile')}
      </Button>
    </form>
  )
}
