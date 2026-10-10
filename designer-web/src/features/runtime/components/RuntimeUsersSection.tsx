import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, KeyRound, Plus, Trash2, UserX } from 'lucide-react'
import { Controller, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { FormErrorAlert, useFieldError } from '@/common/components/form'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/common/components/ui/alert-dialog'
import { Badge } from '@/common/components/ui/badge'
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import {
  useCreateRuntimeUser,
  useDeleteRuntimeUser,
  useRuntimeUsers,
  useUpdateRuntimeUser,
} from '../hooks/useRuntimeAdmin'
import {
  RUNTIME_DISPLAY_NAME_MAX_LENGTH,
  RUNTIME_PASSWORD_MAX_LENGTH,
  RUNTIME_PASSWORD_MIN_LENGTH,
  RUNTIME_USERNAME_MAX_LENGTH,
  runtimeUserCreateSchema,
  type RuntimeUserCreateFormValues,
} from '../schemas/runtime.schema'
import type { RuntimeRole, RuntimeUser, RuntimeUserStatus, RuntimeUserUpdatePayload } from '../types/runtime.types'

const STATUS_VARIANT: Record<RuntimeUserStatus, 'active' | 'warning' | 'secondary'> = {
  ACTIVE: 'active',
  PENDING: 'warning',
  DISABLED: 'secondary',
}

export interface RuntimeUsersSectionProps {
  projectId: string
  roles: RuntimeRole[]
}

/** Runtime accounts of the project: create, approve, change role, disable, reset password, delete. */
export function RuntimeUsersSection({ projectId, roles }: RuntimeUsersSectionProps) {
  const { t } = useTranslation()
  const usersQuery = useRuntimeUsers(projectId)
  const updateUser = useUpdateRuntimeUser(projectId)
  const deleteUser = useDeleteRuntimeUser(projectId)
  const [passwordUser, setPasswordUser] = useState<RuntimeUser | null>(null)
  const [deletingUser, setDeletingUser] = useState<RuntimeUser | null>(null)
  const users = usersQuery.data ?? []
  const pending = users.filter((user) => user.status === 'PENDING').length

  const update = (user: RuntimeUser, payload: RuntimeUserUpdatePayload, successKey: string) =>
    updateUser.mutate(
      { userId: user.id, payload },
      {
        onSuccess: () => toast.success(t(successKey, { name: user.displayName || user.username })),
        onError: (error) => toast.error(getErrorMessage(error, t('runtime.access.saveFailed'))),
      },
    )

  const confirmDelete = () => {
    if (!deletingUser) return
    const name = deletingUser.displayName || deletingUser.username
    deleteUser.mutate(deletingUser.id, {
      onSuccess: () => {
        toast.success(t('runtime.access.userDeleted', { name }))
        setDeletingUser(null)
      },
      onError: (error) => toast.error(getErrorMessage(error, t('runtime.access.saveFailed'))),
    })
  }

  return (
    <section className="space-y-3 rounded-xl border border-border p-4">
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold">{t('runtime.access.usersTitle')}</h3>
        {pending > 0 && (
          <Badge variant="warning" size="sm">
            {t('runtime.access.pendingCount', { count: pending })}
          </Badge>
        )}
      </div>
      <CreateUserForm projectId={projectId} roles={roles} />

      {usersQuery.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {getErrorMessage(usersQuery.error, t('runtime.access.loadError'))}
        </p>
      ) : usersQuery.isLoading ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t('runtime.access.loading')}
        </p>
      ) : users.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
          {t('runtime.access.noUsers')}
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border">
          {users.map((user) => {
            const name = user.displayName || user.username
            return (
              <li key={user.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{name}</p>
                  <p className="truncate font-mono text-[11px] text-muted-foreground">{user.username}</p>
                </div>
                <Badge variant={STATUS_VARIANT[user.status]} size="sm">
                  {t(`runtime.access.status.${user.status}`)}
                </Badge>
                <div className="w-40">
                  <Select
                    value={user.role.id}
                    onValueChange={(roleId) => update(user, { roleId }, 'runtime.access.userUpdated')}
                    disabled={updateUser.isPending}
                  >
                    <SelectTrigger aria-label={t('runtime.access.roleOf', { name })} className="h-8 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((role) => (
                        <SelectItem key={role.id} value={role.id}>
                          {role.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {user.status !== 'ACTIVE' ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="gap-1"
                    disabled={updateUser.isPending}
                    onClick={() =>
                      update(
                        user,
                        { status: 'ACTIVE' },
                        user.status === 'PENDING' ? 'runtime.access.userApproved' : 'runtime.access.userEnabled',
                      )
                    }
                  >
                    <Check size={13} aria-hidden="true" />
                    {user.status === 'PENDING' ? t('runtime.access.approve') : t('runtime.access.enable')}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    disabled={updateUser.isPending}
                    onClick={() => update(user, { status: 'DISABLED' }, 'runtime.access.userDisabled')}
                    aria-label={t('runtime.access.disableUser', { name })}
                    title={t('runtime.access.disableUser', { name })}
                  >
                    <UserX size={14} />
                  </Button>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => setPasswordUser(user)}
                  aria-label={t('runtime.access.resetPassword', { name })}
                  title={t('runtime.access.resetPassword', { name })}
                >
                  <KeyRound size={14} />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setDeletingUser(user)}
                  aria-label={t('runtime.access.deleteUser', { name })}
                  title={t('runtime.access.deleteUser', { name })}
                >
                  <Trash2 size={14} />
                </Button>
              </li>
            )
          })}
        </ul>
      )}

      {passwordUser && (
        <ResetPasswordDialog projectId={projectId} user={passwordUser} onClose={() => setPasswordUser(null)} />
      )}
      <AlertDialog open={Boolean(deletingUser)} onOpenChange={(open) => !open && setDeletingUser(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('runtime.access.deleteUserTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('runtime.access.deleteUserDescription', {
                name: deletingUser?.displayName || deletingUser?.username,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteUser.isPending}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                confirmDelete()
              }}
              disabled={deleteUser.isPending}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {t('runtime.access.deleteConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

function CreateUserForm({ projectId, roles }: { projectId: string; roles: RuntimeRole[] }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const createUser = useCreateRuntimeUser(projectId)
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RuntimeUserCreateFormValues>({
    resolver: zodResolver(runtimeUserCreateSchema),
    defaultValues: { username: '', displayName: '', password: '', roleId: roles[0]?.id ?? '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      const user = await createUser.mutateAsync({
        username: values.username.trim(),
        displayName: values.displayName?.trim() || undefined,
        password: values.password,
        roleId: values.roleId,
      })
      toast.success(t('runtime.access.userCreated', { name: user.displayName || user.username }))
      reset({ username: '', displayName: '', password: '', roleId: values.roleId })
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('runtime.access.saveFailed')) })
    }
  })

  return (
    <form className="space-y-2 rounded-lg bg-muted/40 p-3" onSubmit={(event) => void onSubmit(event)} noValidate>
      <FormErrorAlert message={errors.root?.server?.message} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          label={t('runtime.auth.username')}
          maxLength={RUNTIME_USERNAME_MAX_LENGTH}
          autoComplete="off"
          required
          error={fieldError(errors.username)}
          {...register('username')}
        />
        <Input
          enableSymbols
          label={t('runtime.auth.displayName')}
          maxLength={RUNTIME_DISPLAY_NAME_MAX_LENGTH}
          autoComplete="off"
          error={fieldError(errors.displayName)}
          {...register('displayName')}
        />
        <Input
          label={t('runtime.auth.password')}
          type="password"
          autoComplete="new-password"
          maxLength={RUNTIME_PASSWORD_MAX_LENGTH}
          required
          hint={t('runtime.access.passwordHint', { min: RUNTIME_PASSWORD_MIN_LENGTH })}
          error={fieldError(errors.password)}
          {...register('password')}
        />
        <Controller
          control={control}
          name="roleId"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger label={t('runtime.access.role')} required error={fieldError(errors.roleId)}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {roles.map((role) => (
                  <SelectItem key={role.id} value={role.id}>
                    {role.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>
      <div className="flex justify-end">
        <Button type="submit" size="sm" className="gap-1.5" disabled={isSubmitting || roles.length === 0}>
          <Plus size={14} aria-hidden="true" />
          {t('runtime.access.addUser')}
        </Button>
      </div>
    </form>
  )
}

function ResetPasswordDialog({
  projectId,
  user,
  onClose,
}: {
  projectId: string
  user: RuntimeUser
  onClose: () => void
}) {
  const { t } = useTranslation()
  const updateUser = useUpdateRuntimeUser(projectId)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string>()
  const name = user.displayName || user.username

  const submit = async () => {
    if (password.length < RUNTIME_PASSWORD_MIN_LENGTH) {
      setError(t('validation.minLength', { min: RUNTIME_PASSWORD_MIN_LENGTH }))
      return
    }
    try {
      await updateUser.mutateAsync({ userId: user.id, payload: { password } })
      toast.success(t('runtime.access.passwordReset', { name }))
      onClose()
    } catch (submitError) {
      setError(getErrorMessage(submitError, t('runtime.access.saveFailed')))
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('runtime.access.resetPasswordTitle')}</DialogTitle>
          <DialogDescription>{t('runtime.access.resetPasswordDescription', { name })}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
          noValidate
        >
          <Input
            label={t('runtime.access.newPassword')}
            type="password"
            autoComplete="new-password"
            maxLength={RUNTIME_PASSWORD_MAX_LENGTH}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={error}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={updateUser.isPending}>
              {t('runtime.access.resetPasswordConfirm')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
