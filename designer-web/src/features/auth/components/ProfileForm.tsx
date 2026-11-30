import { useId, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Lock } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Input } from '@/common/components/ui/input'
import { Label } from '@/common/components/ui/label'
import { toast } from '@/common/components/ui/sonner'
import { SettingsCard } from '@/features/settings/components/SettingsCard'
import { getErrorMessage } from '@/services/api'
import type { User } from '@/types/user.types'
import { getRoleLabel } from '@/utils/role-label'
import { useUpdateProfile } from '../hooks/useUpdateProfile'
import { DISPLAY_NAME_MAX_LENGTH, profileSchema, type ProfileFormValues } from '../schemas'
import { AccountStatusBadge } from './AccountStatusBadge'

/** Label column + value column; one row of the account information card. */
function InfoRow({ label, labelFor, children }: { label: string; labelFor?: string; children: ReactNode }) {
  return (
    <div className="grid gap-3 px-5 py-4 sm:grid-cols-3 sm:items-center">
      {labelFor ? (
        <Label htmlFor={labelFor} className="text-pj-body font-medium text-foreground/85 sm:self-start sm:pt-2.5">
          {label}
        </Label>
      ) : (
        <span className="text-pj-body font-medium text-foreground/85">{label}</span>
      )}
      <div className="flex min-w-0 items-center justify-between gap-3 sm:col-span-2">{children}</div>
    </div>
  )
}

function RowNote({ children }: { children: ReactNode }) {
  return <span className="shrink-0 text-right text-xs text-muted-foreground">{children}</span>
}

/** Account information card: editable display name; username, role and status are read-only. */
export function ProfileForm({ user }: { user: User }) {
  const { t, i18n } = useTranslation()
  const nameId = useId()
  const fieldError = useFieldError()
  const updateProfile = useUpdateProfile()
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { displayName: user.displayName },
  })
  const activeSince = new Date(user.createdAt).toLocaleDateString(i18n.language, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      const updated = await updateProfile.mutateAsync(values)
      reset({ displayName: updated.displayName })
      toast.success(t('profile.profileSuccess'))
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('profile.profileError')) })
    }
  })

  return (
    <SettingsCard title={t('profile.accountInfo')} description={t('profile.accountInfoSubtitle')}>
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="divide-y divide-border">
        {errors.root?.server?.message && (
          <div className="px-5 pt-4">
            <FormErrorAlert message={errors.root.server.message} />
          </div>
        )}
        <InfoRow label={t('profile.fullName')} labelFor={nameId}>
          <div className="w-full">
            <Input
              id={nameId}
              required
              maxLength={DISPLAY_NAME_MAX_LENGTH}
              hint={t('profile.displayNameHint')}
              error={fieldError(errors.displayName)}
              {...register('displayName')}
            />
          </div>
        </InfoRow>
        <InfoRow label={t('profile.username')}>
          <span className="flex min-w-0 items-center gap-1.5 rounded border border-border bg-muted/50 px-2.5 py-1 font-mono text-pj-body text-foreground/75">
            <Lock size={14} aria-hidden="true" className="shrink-0 text-placeholder" />
            <span className="truncate">{user.username}</span>
          </span>
          <RowNote>{t('profile.usernameImmutable')}</RowNote>
        </InfoRow>
        <InfoRow label={t('profile.role')}>
          <Badge variant="primary" className="rounded">
            {getRoleLabel(t, user.role)}
          </Badge>
          <RowNote>{t('profile.roleAssignedByAdmin')}</RowNote>
        </InfoRow>
        <InfoRow label={t('profile.status')}>
          <AccountStatusBadge status={user.status} />
          <RowNote>{t('profile.activeSince', { date: activeSince })}</RowNote>
        </InfoRow>
        <div className="flex items-center justify-end gap-2.5 px-5 py-4">
          <Button
            type="button"
            variant="ghost"
            disabled={!isDirty || isSubmitting}
            onClick={() => reset({ displayName: user.displayName })}
          >
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={!isDirty || isSubmitting}>
            {isSubmitting ? t('profile.saving') : t('profile.saveProfile')}
          </Button>
        </div>
      </form>
    </SettingsCard>
  )
}
