import { useState } from 'react'
import { Check, Pencil, History, KeyRound, Lock, LockOpen, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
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
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { formatDateParts } from '@/utils/date.utils'
import {
  useDeleteRuntimeUser,
  useRuntimeUserEvents,
  useRuntimeUsers,
  useUpdateRuntimeUser,
} from '../hooks/useRuntimeAdmin'
import type { RuntimeRole, RuntimeUser, RuntimeUserUpdatePayload } from '../types/runtime.types'
import { RuntimePasswordDialog } from './RuntimePasswordDialog'
import { RuntimeUserStatusBadge } from './RuntimeUserStatusBadge'
import { SimpleTooltip } from '@/common/components/ui/tooltip'

import { RuntimeUserForm } from './RuntimeUserForm'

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
  const [editor, setEditor] = useState<RuntimeUser | 'new' | null>(null)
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
      <div className="flex items-center gap-2">
        <h3 className="text-sm font-semibold">{t('runtime.access.usersTitle')}</h3>
        {pending > 0 && (
          <Badge variant="warning" size="sm">
            {t('runtime.access.pendingCount', { count: pending })}
          </Badge>
        )}
      </div>
      {editor && (
        <Dialog open onOpenChange={(open) => !open && setEditor(null)}>
          <DialogContent className="max-w-lg max-h-[calc(100dvh-32px)] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t(editor === 'new' ? 'runtime.access.addUser' : 'common.edit')}</DialogTitle>
              <DialogDescription>
                {editor === 'new' ? t('runtime.access.usersTitle') : editor.employeeCode}
              </DialogDescription>
            </DialogHeader>
            <RuntimeUserForm
              projectId={projectId}
              roles={roles}
              user={editor === 'new' ? undefined : editor}
              onSaved={() => setEditor(null)}
            />
          </DialogContent>
        </Dialog>
      )}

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
                <Badge variant="outline">
                  {roles.find((role) => role.id === user.roleId)?.name ?? t('runtime.access.unknownRole')}
                </Badge>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`${t('common.edit')} ${name}`}
                  onClick={() => setEditor(user)}
                >
                  <Pencil size={14} />
                </Button>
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

      <Button size="sm" onClick={() => setEditor('new')}>
        <Plus size={14} aria-hidden="true" />
        {t('common.add')}
      </Button>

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
