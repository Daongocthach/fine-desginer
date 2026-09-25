import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Crown, Plus, Trash2, Users } from 'lucide-react'
import type { Project, ProjectMember, ProjectPermission } from './project.types'
import { getAvatarColor, getOwnerInitials } from './project-defaults'
import { useProjectMemberMutations, useProjectMembers } from './use-project-members'

import { getRoleLabel } from '@/utils/role-label'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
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
  const queries = useProjectMembers(project.id)
  const { create, update, remove } = useProjectMemberMutations(project.id)
  const members = queries.members.data ?? emptyMembers
  const candidates = queries.candidates.data ?? []
  const [selectedUserId, setSelectedUserId] = useState('')
  const effectiveSelectedUserId = candidates.some((candidate) => candidate.id === selectedUserId)
    ? selectedUserId
    : (candidates[0]?.id ?? '')
  const [permission, setPermission] = useState<ProjectPermission>('VIEW')
  const loading = queries.members.isLoading || queries.candidates.isLoading
  const saving = create.isPending
  const [error, setError] = useState('')
  const queryError = queries.members.error ?? queries.candidates.error
  const displayError =
    error || (queryError instanceof Error ? queryError.message : queryError ? 'Không thể tải thành viên dự án.' : '')

  // Delete member dialog state
  const [deletingMember, setDeletingMember] = useState<ProjectMember | null>(null)
  const isDeletingMember = remove.isPending

  async function addMember(event: FormEvent) {
    event.preventDefault()
    if (!effectiveSelectedUserId) return
    setError('')
    try {
      await create.mutateAsync({
        userId: effectiveSelectedUserId,
        permission,
      })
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
      toast.success(`Đã cập nhật quyền cho ${member.user.displayName || member.user.email}!`)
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
      toast.success(`Đã xóa ${deletingMember.user.displayName || deletingMember.user.email} khỏi dự án!`)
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
              className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {displayError}
            </p>
          )}

          <form
            onSubmit={addMember}
            className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[1fr_140px_auto] items-center dark:border-slate-800 dark:bg-[#09101d]"
          >
            {candidates.length ? (
              <Select value={effectiveSelectedUserId} onValueChange={setSelectedUserId} disabled={saving}>
                <SelectTrigger className="bg-white border-slate-300 dark:bg-[#070d18] dark:border-slate-700">
                  <SelectValue placeholder={t('projectMembers.selectUserPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {candidates.map((candidate) => (
                    <SelectItem key={candidate.id} value={candidate.id}>
                      {candidate.displayName || candidate.email} · {candidate.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <div className="text-xs text-slate-500 py-2 px-3 bg-white rounded-xl border border-slate-200 dark:bg-[#070d18] dark:border-slate-800">
                {t('projectMembers.noCandidates')}
              </div>
            )}

            <Select
              value={permission}
              onValueChange={(val) => setPermission(val as ProjectPermission)}
              disabled={saving}
            >
              <SelectTrigger className="bg-white border-slate-300 dark:bg-[#070d18] dark:border-slate-700">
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

            <Button type="submit" disabled={!selectedUserId || saving} className="gap-1.5 shrink-0">
              <Plus size={16} />
              <span>{t('projectMembers.add')}</span>
            </Button>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0b1324]">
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
                  const name = member.user.displayName || member.user.email || 'Thành viên'
                  const initials = getOwnerInitials(name)
                  const avatarStyle = getAvatarColor(initials)
                  return (
                    <div
                      key={member.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="relative shrink-0 pt-1.5">
                          <div
                            className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold ${avatarStyle.bg} ${avatarStyle.text}`}
                          >
                            {initials}
                          </div>
                          {isOwner && (
                            <span
                              title={t('projectMembers.ownerBadge')}
                              className="absolute top-0 left-1/2 -translate-x-1/2 z-10 flex items-center justify-center pointer-events-none"
                            >
                              <Crown
                                size={13}
                                className="fill-amber-400 text-amber-500 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
                              />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <strong className="truncate text-sm text-slate-900 dark:text-white">
                              {member.user.displayName || member.user.email}
                            </strong>
                            {isOwner && (
                              <Badge variant="warning" className="text-[10px] py-0 px-2">
                                <Crown size={11} className="mr-1 inline" /> {t('projectMembers.ownerBadge')}
                              </Badge>
                            )}
                          </div>
                          <p className="truncate text-xs text-slate-500">
                            {member.user.email} · {getRoleLabel(t, member.user.role)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="w-36">
                          <Select
                            disabled={isOwner}
                            value={member.permission}
                            onValueChange={(val) => void changePermission(member, val as ProjectPermission)}
                          >
                            <SelectTrigger className="h-8 text-xs bg-white border-slate-300 dark:bg-[#070d18] dark:border-slate-700 disabled:opacity-60">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {permissions.map((item) => (
                                <SelectItem key={item} value={item}>
                                  {t(`projectMembers.permissions.${item}` as const, { defaultValue: item })}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={isOwner}
                          onClick={() => setDeletingMember(member)}
                          aria-label={t('projectMembers.deleteAria', { email: member.user.email })}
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

      {/* Remove Member Alert Dialog */}
      <AlertDialog open={Boolean(deletingMember)} onOpenChange={(open) => !open && setDeletingMember(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('projectMembers.deleteModal.title')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('projectMembers.deleteModal.description', {
                name: deletingMember?.user.displayName || deletingMember?.user.email,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingMember}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault()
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
