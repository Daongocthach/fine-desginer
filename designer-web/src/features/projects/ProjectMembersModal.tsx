import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus, Trash2, Users } from 'lucide-react'
import type { Project, ProjectMember, ProjectPermission } from './project.types'
import { getAvatarColor, getOwnerInitials } from './project-defaults'
import { useProjectMemberMutations, useProjectMembers } from './use-project-members'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { toast } from '@/components/ui/sonner'

interface ProjectMembersModalProps {
  project: Project
  onClose: () => void
}

const permissions: ProjectPermission[] = ['VIEW', 'EDIT', 'ADMIN']
const emptyMembers: ProjectMember[] = []

export default function ProjectMembersModal({ project, onClose }: ProjectMembersModalProps) {
  const { t } = useTranslation()
  const candidateStatusId = useId()
  const [username, setUsername] = useState('')
  const normalizedUsername = username.trim().toLowerCase()
  const queries = useProjectMembers(project.id, normalizedUsername)
  const { create, update, remove } = useProjectMemberMutations(project.id)
  const members = queries.members.data ?? emptyMembers
  const candidate = queries.candidates.data?.[0]
  const [permission, setPermission] = useState<ProjectPermission>('VIEW')
  const loading = queries.members.isLoading
  const saving = create.isPending
  const [error, setError] = useState('')
  const queryError = queries.members.error ?? queries.candidates.error
  const displayError =
    error || (queryError instanceof Error ? queryError.message : queryError ? 'Không thể tải thành viên dự án.' : '')

  const [deletingMember, setDeletingMember] = useState<ProjectMember | null>(null)
  const isDeletingMember = remove.isPending

  async function addMember(event: FormEvent) {
    event.preventDefault()
    if (!candidate) return
    setError('')
    try {
      await create.mutateAsync({
        userId: candidate.id,
        permission,
      })
      setUsername('')
      toast.success('Đã thêm thành viên vào dự án!')
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : 'Không thể thêm thành viên.'
      setError(msg)
      toast.error(msg)
    }
  }

  async function changePermission(member: ProjectMember, nextPermission: ProjectPermission) {
    setError('')
    try {
      await update.mutateAsync({ memberId: member.id, permission: nextPermission })
      toast.success(`Đã cập nhật quyền cho ${member.user.displayName || member.user.username}!`)
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : 'Không thể cập nhật quyền.'
      setError(msg)
      toast.error(msg)
    }
  }

  async function confirmRemoveMember() {
    if (!deletingMember) return
    setError('')
    try {
      await remove.mutateAsync(deletingMember.id)
      toast.success(`Đã xóa ${deletingMember.user.displayName || deletingMember.user.username} khỏi dự án!`)
      setDeletingMember(null)
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : 'Không thể xóa thành viên.'
      setError(msg)
      toast.error(msg)
    }
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users size={20} className="text-blue-400" />
              <span>{t('projectMembers.title')}</span>
            </DialogTitle>
            <DialogDescription>
              {project.name} {project.code && `· ${project.code}`}
            </DialogDescription>
          </DialogHeader>

          {displayError && (
            <p
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {displayError}
            </p>
          )}

          <form
            onSubmit={addMember}
            className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#09101d]"
          >
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_170px_auto]">
              <Input
                label={t('projectMembers.usernameLabel')}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                placeholder={t('projectMembers.usernamePlaceholder')}
                autoComplete="off"
                disabled={saving}
                aria-describedby={normalizedUsername ? candidateStatusId : undefined}
              />

              <Select
                value={permission}
                onValueChange={(val) => setPermission(val as ProjectPermission)}
                disabled={saving}
              >
                <SelectTrigger label={t('projectMembers.permissionLabel')}>
                  <SelectValue placeholder={t('projectMembers.permissionPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {permissions.map((item) => (
                    <SelectItem key={item} value={item}>
                      {t(`projectMembers.permissions.${item}` as const, { defaultValue: item })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button type="submit" disabled={!candidate || saving} className="gap-1.5 shrink-0">
                <Plus size={16} />
                <span>{t('projectMembers.add')}</span>
              </Button>
            </div>
            {normalizedUsername && (
              <p id={candidateStatusId} aria-live="polite" className="truncate px-1 text-xs text-muted-foreground">
                {queries.candidates.isFetching
                  ? t('projectMembers.searchingUsername')
                  : candidate
                    ? candidate.displayName || candidate.username
                    : t('projectMembers.noCandidates')}
              </p>
            )}
          </form>

          <div className="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1324]">
            {loading ? (
              <p className="p-5 text-sm text-slate-500 dark:text-slate-400 text-center">
                {t('projectMembers.loading')}
              </p>
            ) : members.length === 0 ? (
              <p className="p-5 text-sm text-slate-500 dark:text-slate-400 text-center">{t('projectMembers.empty')}</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {members.map((member) => {
                  const isOwner = member.userId === project.ownerId
                  const name = member.user.displayName || member.user.username || 'Thành viên'
                  const initials = getOwnerInitials(name)
                  const avatarStyle = getAvatarColor(initials)
                  return (
                    <div
                      key={member.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${avatarStyle.bg} ${avatarStyle.text}`}
                        >
                          {initials}
                        </div>
                        <div className="min-w-0">
                          <strong className="block truncate text-sm text-slate-900 dark:text-white">{name}</strong>
                          {isOwner && (
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {t(`projectMembers.permissions.${member.permission}` as const, {
                                defaultValue: member.permission,
                              })}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {!isOwner && (
                          <div className="w-40">
                            <Select
                              value={member.permission}
                              onValueChange={(val) => void changePermission(member, val as ProjectPermission)}
                            >
                              <SelectTrigger
                                aria-label={`${t('projectMembers.permissionLabel')}: ${name}`}
                                className="h-8 text-xs"
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent className="text-xs">
                                {permissions.map((item) => (
                                  <SelectItem key={item} value={item}>
                                    {t(`projectMembers.permissions.${item}` as const, { defaultValue: item })}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={isOwner}
                          onClick={() => setDeletingMember(member)}
                          aria-label={t('projectMembers.deleteAria', { username: member.user.username })}
                          className="h-8 w-8 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Trash2 size={16} className="text-rose-600 dark:text-rose-400" />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <p className="text-xs text-slate-500">
            VIEW: {t('projectMembers.permissions.VIEW')} · EDIT: {t('projectMembers.permissions.EDIT')} · ADMIN:{' '}
            {t('projectMembers.permissions.ADMIN')}.
          </p>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deletingMember)} onOpenChange={(open) => !open && setDeletingMember(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('projectMembers.deleteModal.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('projectMembers.deleteModal.description', {
                name: deletingMember?.user.displayName || deletingMember?.user.username,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingMember}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                void confirmRemoveMember()
              }}
              disabled={isDeletingMember}
              className="bg-rose-600 hover:bg-rose-500 text-white"
            >
              {isDeletingMember ? t('projectMembers.deleteModal.deleting') : t('projectMembers.deleteModal.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
