import { useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { Check, History, KeyRound, Lock, LockOpen, Plus, Trash2 } from 'lucide-react'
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
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Input } from '@/common/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { formatDateParts } from '@/utils/date.utils'
import {
  useCreateRuntimeUser,
  useDeleteRuntimeUser,
  useRuntimeOrganization,
  useRuntimeUserEvents,
  useRuntimeUsers,
  useUpdateRuntimeUser,
} from '../hooks/useRuntimeAdmin'
import {
  RUNTIME_EMPLOYEE_CODE_MAX_LENGTH,
  RUNTIME_ORGANIZATION_MAX_LENGTH,
  RUNTIME_PASSWORD_MAX_LENGTH,
  RUNTIME_PASSWORD_MIN_LENGTH,
  runtimeUserCreateSchema,
  type RuntimeUserCreateFormValues,
} from '../schemas/runtime.schema'
import type { RuntimeRole, RuntimeUser, RuntimeUserUpdatePayload } from '../types/runtime.types'
import { RuntimePasswordDialog } from './RuntimePasswordDialog'
import { RuntimeUserStatusBadge } from './RuntimeUserStatusBadge'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

export interface RuntimeUsersSectionProps {
  projectId: string
  roles: RuntimeRole[]
}

/**
 * Runtime accounts of the project (stored in the project's own schema):
 * create, approve, change role, lock, reset password, sign-in history, delete.
 * Changes apply at once.
 */
export function RuntimeUsersSection({ projectId, roles }: RuntimeUsersSectionProps) {
  const { t, i18n } = useTranslation()
  const usersQuery = useRuntimeUsers(projectId)
  const updateUser = useUpdateRuntimeUser(projectId)
  const deleteUser = useDeleteRuntimeUser(projectId)
  const [passwordUser, setPasswordUser] = useState<RuntimeUser | null>(null)
  const [historyUser, setHistoryUser] = useState<RuntimeUser | null>(null)
  const [deletingUser, setDeletingUser] = useState<RuntimeUser | null>(null)
  const users = usersQuery.data ?? []
  const pending = users.filter((user) => user.status === 'PENDING').length

  const update = (user: RuntimeUser, payload: RuntimeUserUpdatePayload, successKey: string) =>
    updateUser.mutate(
      { userId: user.id, payload },
      {
        onSuccess: () => toast.success(t(successKey, { name: user.employeeCode })),
        onError: (error) => toast.error(getErrorMessage(error, t('runtime.access.saveFailed'))),
      },
    )

  const confirmDelete = () => {
    if (!deletingUser) return
    const name = deletingUser.employeeCode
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
      <div>
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">{t('runtime.access.usersTitle')}</h3>
          {pending > 0 && (
            <Badge variant="warning" size="sm">
              {t('runtime.access.pendingCount', { count: pending })}
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{t('runtime.access.usersDescription')}</p>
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
            const name = user.employeeCode
            const created = formatDateParts(user.createdAt, i18n.language)
            return (
              <li key={user.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono font-medium">{name}</p>
                  <p className="truncate text-2xs text-muted-foreground">
                    {[user.department, user.workshop].filter(Boolean).join(' · ') || '—'}
                    {' · '}
                    {t('runtime.access.createdAt', { date: created.date })}
                  </p>
                </div>
                <RuntimeUserStatusBadge status={user.status} />
                <div className="w-40">
                  <Select
                    value={user.roleId}
                    onValueChange={(roleId) => update(user, { roleId }, 'runtime.access.userUpdated')}
                    disabled={updateUser.isPending}
                  >
                    <SelectTrigger aria-label={t('runtime.access.roleOf', { name })} className="h-8 text-xs">
                      <SelectValue placeholder={t('runtime.access.unknownRole')} />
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
                {user.status === 'ACTIVE' ? (
                  <SimpleTooltip content={t('runtime.access.lockUser', { name })}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={updateUser.isPending}
                      onClick={() => update(user, { status: 'LOCKED' }, 'runtime.access.userLocked')}
                      aria-label={t('runtime.access.lockUser', { name })}
                    >
                      <Lock size={14} />
                    </Button>
                  </SimpleTooltip>
                ) : (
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
                        user.status === 'PENDING' ? 'runtime.access.userApproved' : 'runtime.access.userUnlocked',
                      )
                    }
                  >
                    {user.status === 'PENDING' ? (
                      <Check size={13} aria-hidden="true" />
                    ) : (
                      <LockOpen size={13} aria-hidden="true" />
                    )}
                    {user.status === 'PENDING' ? t('runtime.access.approve') : t('runtime.access.unlock')}
                  </Button>
                )}
                <SimpleTooltip content={t('runtime.access.history', { name })}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setHistoryUser(user)}
                    aria-label={t('runtime.access.history', { name })}
                  >
                    <History size={14} />
                  </Button>
                </SimpleTooltip>
                <SimpleTooltip content={t('runtime.access.resetPassword', { name })}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => setPasswordUser(user)}
                    aria-label={t('runtime.access.resetPassword', { name })}
                  >
                    <KeyRound size={14} />
                  </Button>
                </SimpleTooltip>
                <SimpleTooltip content={t('runtime.access.deleteUser', { name })}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setDeletingUser(user)}
                    aria-label={t('runtime.access.deleteUser', { name })}
                  >
                    <Trash2 size={14} />
                  </Button>
                </SimpleTooltip>
              </li>
            )
          })}
        </ul>
      )}

      {passwordUser && (
        <RuntimePasswordDialog
          name={passwordUser.employeeCode}
          pending={updateUser.isPending}
          onSubmit={async (password) => {
            await updateUser.mutateAsync({ userId: passwordUser.id, payload: { password } })
            toast.success(t('runtime.access.passwordReset', { name: passwordUser.employeeCode }))
          }}
          onClose={() => setPasswordUser(null)}
        />
      )}
      {historyUser && (
        <SignInHistoryDialog projectId={projectId} user={historyUser} onClose={() => setHistoryUser(null)} />
      )}
      <AlertDialog open={Boolean(deletingUser)} onOpenChange={(open) => !open && setDeletingUser(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('runtime.access.deleteUserTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('runtime.access.deleteUserDescription', { name: deletingUser?.employeeCode })}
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
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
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
  const organization = useRuntimeOrganization(projectId).data
  const listId = `runtime-org-${projectId}`
  const {
    control,
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RuntimeUserCreateFormValues>({
    resolver: zodResolver(runtimeUserCreateSchema),
    defaultValues: { employeeCode: '', department: '', workshop: '', password: '', roleId: roles[0]?.id ?? '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    try {
      const user = await createUser.mutateAsync({
        employeeCode: values.employeeCode.trim(),
        department: values.department?.trim() || null,
        workshop: values.workshop?.trim() || null,
        password: values.password,
        roleId: values.roleId,
      })
      toast.success(t('runtime.access.userCreated', { name: user.employeeCode }))
      reset({ employeeCode: '', department: '', workshop: '', password: '', roleId: values.roleId })
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error, t('runtime.access.saveFailed')) })
    }
  })

  return (
    <form className="space-y-2" onSubmit={(event) => void onSubmit(event)} noValidate>
      <FormErrorAlert message={errors.root?.server?.message} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Input
          label={t('runtime.auth.employeeCode')}
          maxLength={RUNTIME_EMPLOYEE_CODE_MAX_LENGTH}
          autoComplete="off"
          required
          className="uppercase"
          error={fieldError(errors.employeeCode)}
          {...register('employeeCode')}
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
        <Input
          enableSymbols
          label={t('runtime.auth.department')}
          maxLength={RUNTIME_ORGANIZATION_MAX_LENGTH}
          autoComplete="off"
          list={`${listId}-departments`}
          error={fieldError(errors.department)}
          {...register('department')}
        />
        <Input
          enableSymbols
          label={t('runtime.auth.workshop')}
          maxLength={RUNTIME_ORGANIZATION_MAX_LENGTH}
          autoComplete="off"
          list={`${listId}-workshops`}
          error={fieldError(errors.workshop)}
          {...register('workshop')}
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
      <datalist id={`${listId}-departments`}>
        {organization?.departments.map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>
      <datalist id={`${listId}-workshops`}>
        {organization?.workshops.map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>
      <div className="flex justify-end">
        <Button type="submit" size="sm" className="gap-1.5" disabled={isSubmitting || roles.length === 0}>
          <Plus size={14} aria-hidden="true" />
          {t('runtime.access.addUser')}
        </Button>
      </div>
    </form>
  )
}

function SignInHistoryDialog({
  projectId,
  user,
  onClose,
}: {
  projectId: string
  user: RuntimeUser
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const eventsQuery = useRuntimeUserEvents(projectId, user.id)
  const events = eventsQuery.data ?? []

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('runtime.access.historyTitle')}</DialogTitle>
          <DialogDescription>{user.employeeCode}</DialogDescription>
        </DialogHeader>
        {eventsQuery.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(eventsQuery.error, t('runtime.access.loadError'))}
          </p>
        ) : eventsQuery.isLoading ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t('runtime.access.loading')}
          </p>
        ) : events.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('runtime.access.historyEmpty')}</p>
        ) : (
          <ul className="max-h-80 divide-y divide-border overflow-y-auto rounded-lg border border-border text-xs">
            {events.map((event) => {
              const when = formatDateParts(event.createdAt, i18n.language)
              return (
                <li key={event.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className={event.action === 'login_failed' ? 'text-destructive' : undefined}>
                    {t(`runtime.access.events.${event.action}`, { defaultValue: event.action })}
                  </span>
                  <span className="text-muted-foreground">
                    {when.date} {when.time}
                    {event.ipAddress ? ` · ${event.ipAddress}` : ''}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  )
}
