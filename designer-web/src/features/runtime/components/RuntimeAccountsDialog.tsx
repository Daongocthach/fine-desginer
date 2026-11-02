import { useState } from 'react'
import { Check, KeyRound, Lock, LockOpen } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { useRuntimeAccounts, useUpdateRuntimeAccount } from '../hooks/useRuntimeAccounts'
import { useRuntimeSessionStore } from '../stores/runtime-session.store'
import type { RuntimeAccountUpdatePayload, RuntimeUser } from '../types/runtime.types'
import { RuntimePasswordDialog } from './RuntimePasswordDialog'
import { RuntimeUserStatusBadge } from './RuntimeUserStatusBadge'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

export interface RuntimeAccountsDialogProps {
  projectId: string
  viewerKey: string
  /** The signed-in account: listed, but it cannot change itself here. */
  currentUserId: string
  onClose: () => void
}

/**
 * Runtime accounts of the project inside the runtime: roles with `users.view`
 * see them, roles with `users.manage` approve, lock, change the role and
 * reset the password of the others.
 */
export function RuntimeAccountsDialog({ projectId, viewerKey, currentUserId, onClose }: RuntimeAccountsDialogProps) {
  const { t } = useTranslation()
  const accountsQuery = useRuntimeAccounts(projectId, viewerKey)
  const update = useUpdateRuntimeAccount(projectId, viewerKey)
  const canManage = useRuntimeSessionStore((state) => Boolean(state.user?.role?.permissions.includes('users.manage')))
  const [passwordUser, setPasswordUser] = useState<RuntimeUser | null>(null)
  const roles = accountsQuery.data?.roles ?? []
  const users = accountsQuery.data?.users ?? []

  const change = (user: RuntimeUser, payload: RuntimeAccountUpdatePayload, successKey: string) =>
    update.mutate(
      { userId: user.id, payload },
      {
        onSuccess: () => toast.success(t(successKey, { name: user.employeeCode })),
        onError: (error) => toast.error(getErrorMessage(error, t('runtime.access.saveFailed'))),
      },
    )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('runtime.accounts.title')}</DialogTitle>
          <DialogDescription className="sr-only">
            {canManage ? t('runtime.accounts.manageDescription') : t('runtime.accounts.viewDescription')}
          </DialogDescription>
        </DialogHeader>
        {accountsQuery.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {getErrorMessage(accountsQuery.error, t('runtime.access.loadError'))}
          </p>
        ) : accountsQuery.isLoading ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t('runtime.access.loading')}
          </p>
        ) : users.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            {t('runtime.access.noUsers')}
          </p>
        ) : (
          <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {users.map((user) => {
              const editable = canManage && user.id !== currentUserId
              return (
                <li key={user.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-mono font-medium">{user.employeeCode}</p>
                    <p className="truncate text-2xs text-muted-foreground">
                      {[user.department, user.workshop].filter(Boolean).join(' · ') || '—'}
                    </p>
                  </div>
                  <RuntimeUserStatusBadge status={user.status} />
                  {editable ? (
                    <div className="w-40">
                      <Select
                        value={user.roleId}
                        onValueChange={(roleId) => change(user, { roleId }, 'runtime.access.userUpdated')}
                        disabled={update.isPending}
                      >
                        <SelectTrigger
                          aria-label={t('runtime.access.roleOf', { name: user.employeeCode })}
                          className="h-8 text-xs"
                        >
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
                  ) : (
                    <span className="w-40 truncate text-xs text-muted-foreground">
                      {user.role?.name ?? t('runtime.access.unknownRole')}
                    </span>
                  )}
                  {editable && (
                    <>
                      {user.status === 'ACTIVE' ? (
                        <SimpleTooltip content={t('runtime.access.lockUser', { name: user.employeeCode })}>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            disabled={update.isPending}
                            onClick={() => change(user, { status: 'LOCKED' }, 'runtime.access.userLocked')}
                            aria-label={t('runtime.access.lockUser', { name: user.employeeCode })}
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
                          disabled={update.isPending}
                          onClick={() =>
                            change(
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
                      <SimpleTooltip content={t('runtime.access.resetPassword', { name: user.employeeCode })}>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setPasswordUser(user)}
                          aria-label={t('runtime.access.resetPassword', { name: user.employeeCode })}
                        >
                          <KeyRound size={14} />
                        </Button>
                      </SimpleTooltip>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        {passwordUser && (
          <RuntimePasswordDialog
            name={passwordUser.employeeCode}
            pending={update.isPending}
            onSubmit={async (password) => {
              await update.mutateAsync({ userId: passwordUser.id, payload: { password } })
              toast.success(t('runtime.access.passwordReset', { name: passwordUser.employeeCode }))
            }}
            onClose={() => setPasswordUser(null)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
