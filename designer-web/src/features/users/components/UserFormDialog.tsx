import { useId, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { AtSign, Check, KeyRound, Lock, User as UserIcon, UserPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import { Dialog } from '@/common/components/ui/dialog'
import { FormDialogContent } from '@/common/components/ui/form-dialog'
import { Input } from '@/common/components/ui/input'
import type { AccessRole } from '@/features/access-control/types'
import { getErrorMessage } from '@/services/api'
import type { User } from '@/types/user.types'
import { formatDateParts } from '@/utils/date.utils'
import { getAvatarStyle, getInitials } from '@/utils/avatar.utils'
import { useCreateUser, useUpdateUser } from '../hooks/useUsers'
import {
  createUserSchema,
  editUserSchema,
  USER_NAME_MAX_LENGTH,
  USER_PASSWORD_MAX_LENGTH,
  type UserFormValues,
} from '../schemas'
import { toCreateUserPayload, toUpdateUserPayload, toUserFormValues } from '../utils/user.mapper'
import { UserRoleField, UserStatusField } from './UserFormFields'

interface UserFormDialogProps {
  open: boolean
  /** User being edited; null to create one. */
  user: User | null
  roles: readonly AccessRole[]
  onClose: () => void
}

export function UserFormDialog({ open, user, roles, onClose }: UserFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && <UserForm key={user?.id ?? 'new'} user={user} roles={roles} onClose={onClose} />}
    </Dialog>
  )
}

function UserForm({ user, roles, onClose }: Omit<UserFormDialogProps, 'open'>) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const createUser = useCreateUser()
  const updateUser = useUpdateUser()
  const editing = Boolean(user)
  // When editing, the password field only appears after "Reset password".
  const [resettingPassword, setResettingPassword] = useState(false)
  const {
    control,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UserFormValues>({
    resolver: zodResolver(editing ? editUserSchema : createUserSchema),
    defaultValues: toUserFormValues(user),
  })
  const roleId = useId()

  const onSubmit = handleSubmit(async (values) => {
    try {
      if (user) await updateUser.mutateAsync({ id: user.id, payload: toUpdateUserPayload(values) })
      else await createUser.mutateAsync(toCreateUserPayload(values))
      onClose()
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('users.saveError')) })
    }
  })

  return (
    <FormDialogContent
      title={editing ? t('users.modal.editTitle') : t('users.modal.createTitle')}
      description={editing ? t('users.modal.editSubtitle') : t('users.modal.subtitle')}
      headerExtra={user && <EditedUserSummary user={user} />}
      onSubmit={(event) => void onSubmit(event)}
      footerStart={
        editing &&
        !resettingPassword && (
          <Button
            type="button"
            variant="ghost"
            className="px-0 text-primary hover:bg-transparent hover:text-primary/80"
            onClick={() => setResettingPassword(true)}
          >
            <KeyRound size={16} aria-hidden="true" />
            {t('users.modal.resetPassword')}
          </Button>
        )
      }
      footer={
        <>
          <Button type="button" variant="outline" size="lg" onClick={onClose} disabled={isSubmitting}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" size="lg" disabled={isSubmitting}>
            {isSubmitting ? null : editing ? <Check aria-hidden="true" /> : <UserPlus aria-hidden="true" />}
            {isSubmitting ? t('users.modal.saving') : editing ? t('users.modal.updateBtn') : t('users.modal.createBtn')}
          </Button>
        </>
      }
    >
      <FormErrorAlert message={errors.root?.server?.message} />
      <Input
        enableSymbols
        label={t('users.modal.nameLabel')}
        required
        startIcon={<UserIcon size={16} />}
        placeholder={t('users.modal.namePlaceholder')}
        maxLength={USER_NAME_MAX_LENGTH}
        className="h-11"
        error={fieldError(errors.displayName)}
        {...register('displayName')}
      />
      {editing ? (
        <div className="relative">
          <Input
            label={t('users.modal.usernameLabel')}
            required
            readOnly
            startIcon={<AtSign size={16} />}
            hint={t('users.modal.usernameLockedHint')}
            className="h-11 bg-muted pr-10 text-muted-foreground hover:bg-muted focus-visible:bg-muted"
            {...register('username')}
          />
          <Lock size={16} aria-hidden="true" className="absolute right-3 top-9 text-muted-foreground" />
        </div>
      ) : (
        <Input
          label={t('users.modal.usernameLabel')}
          required
          type="text"
          startIcon={<AtSign size={16} />}
          placeholder={t('users.modal.usernamePlaceholder')}
          autoComplete="username"
          maxLength={USER_NAME_MAX_LENGTH}
          className="h-11"
          hint={t('users.modal.usernameHint')}
          error={fieldError(errors.username)}
          {...register('username')}
        />
      )}
      {(!editing || resettingPassword) && (
        <Input
          label={editing ? t('users.modal.newPasswordLabel') : t('users.modal.passwordLabel')}
          required={!editing}
          type="password"
          startIcon={<KeyRound size={16} />}
          autoComplete="new-password"
          autoFocus={resettingPassword}
          maxLength={USER_PASSWORD_MAX_LENGTH}
          className="h-11"
          error={fieldError(errors.password)}
          {...register('password')}
        />
      )}
      <UserRoleField control={control} roles={roles} id={roleId} error={fieldError(errors.role)} />
      <UserStatusField control={control} fullWidth={editing} />
    </FormDialogContent>
  )
}

/** Avatar, name and creation date of the user being edited (dialog header). */
function EditedUserSummary({ user }: { user: User }) {
  const { t, i18n } = useTranslation()
  const name = user.displayName || user.username
  const initials = getInitials(name)
  return (
    <div className="flex items-center gap-3 text-sm">
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
        style={getAvatarStyle(initials)}
      >
        {initials}
      </span>
      <span className="font-medium text-foreground">{name}</span>
      <span aria-hidden="true" className="size-1 rounded-full bg-muted-foreground/60" />
      <span className="text-muted-foreground">
        {t('users.modal.createdOn', { date: formatDateParts(user.createdAt, i18n.language).date })}
      </span>
    </div>
  )
}
