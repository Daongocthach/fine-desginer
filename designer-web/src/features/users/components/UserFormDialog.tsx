import { useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, FormSelect, useFieldError } from '@/common/components/form'
import { Button } from '@/common/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import type { AccessRole } from '@/features/access-control/types'
import { getErrorMessage } from '@/services/api'
import type { User } from '@/types/user.types'
import { getRoleLabel } from '@/utils/role-label'
import { useCreateUser, useUpdateUser } from '../hooks/useUsers'
import {
  createUserSchema,
  editUserSchema,
  USER_NAME_MAX_LENGTH,
  USER_PASSWORD_MAX_LENGTH,
  type UserFormValues,
} from '../schemas'
import { toCreateUserPayload, toUpdateUserPayload, toUserFormValues } from '../utils/user.mapper'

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
  const roleOptions = useMemo(
    () => roles.map((role) => ({ value: role.code, label: getRoleLabel(t, role.code, role.name) })),
    [roles, t],
  )
  const statusOptions = useMemo(
    () => [
      { value: 'ACTIVE', label: t('users.active') },
      { value: 'INACTIVE', label: t('users.inactive') },
    ],
    [t],
  )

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
    <DialogContent className="max-w-lg">
      <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
        <DialogHeader>
          <DialogTitle>{editing ? t('users.modal.editTitle') : t('users.modal.createTitle')}</DialogTitle>
          <DialogDescription className="sr-only">{t('users.modal.subtitle')}</DialogDescription>
        </DialogHeader>
        <Input
          enableSymbols
          label={t('users.modal.nameLabel')}
          required
          maxLength={USER_NAME_MAX_LENGTH}
          error={fieldError(errors.displayName)}
          {...register('displayName')}
        />
        <Input
          label={t('users.modal.usernameLabel')}
          required
          type="text"
          autoComplete="username"
          maxLength={USER_NAME_MAX_LENGTH}
          error={fieldError(errors.username)}
          {...register('username')}
        />
        <Input
          label={editing ? t('users.modal.newPasswordLabel') : t('users.modal.passwordLabel')}
          required={!editing}
          type="password"
          autoComplete="new-password"
          maxLength={USER_PASSWORD_MAX_LENGTH}
          error={fieldError(errors.password)}
          {...register('password')}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormSelect control={control} name="role" label={t('users.modal.roleLabel')} options={roleOptions} />
          <FormSelect control={control} name="status" label={t('users.modal.statusLabel')} options={statusOptions} />
        </div>
        <FormErrorAlert message={errors.root?.server?.message} />
        <DialogFooter className="border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? t('users.modal.saving') : editing ? t('users.modal.updateBtn') : t('users.modal.createBtn')}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}
