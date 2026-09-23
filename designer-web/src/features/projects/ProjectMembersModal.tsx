import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Crown, Plus, Trash2, UserRound, Users } from 'lucide-react'
import { projectMembersApi } from '../../api/project-members.api'
import type { Project, ProjectMember, ProjectMemberCandidate, ProjectPermission } from './project.types'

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
  onMemberCountChange: (projectId: string, count: number) => void
}

const permissions: ProjectPermission[] = ['VIEW', 'EDIT', 'ADMIN']

export default function ProjectMembersModal({ project, onClose, onMemberCountChange }: ProjectMembersModalProps) {
  const { t } = useTranslation()
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [candidates, setCandidates] = useState<ProjectMemberCandidate[]>([])
  const [selectedUserId, setSelectedUserId] = useState('')
  const [permission, setPermission] = useState<ProjectPermission>('VIEW')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Delete member dialog state
  const [deletingMember, setDeletingMember] = useState<ProjectMember | null>(null)
  const [isDeletingMember, setIsDeletingMember] = useState(false)

  async function reload() {
    const [nextMembers, nextCandidates] = await Promise.all([
      projectMembersApi.list(project.id),
      projectMembersApi.candidates(project.id),
    ])
    setMembers(nextMembers)
    setCandidates(nextCandidates)
    setSelectedUserId((current) =>
      nextCandidates.some((candidate) => candidate.id === current) ? current : (nextCandidates[0]?.id ?? ''),
    )
    onMemberCountChange(project.id, nextMembers.length)
  }

  useEffect(() => {
    Promise.all([projectMembersApi.list(project.id), projectMembersApi.candidates(project.id)])
      .then(([nextMembers, nextCandidates]) => {
        setMembers(nextMembers)
        setCandidates(nextCandidates)
        setSelectedUserId(nextCandidates[0]?.id ?? '')
        onMemberCountChange(project.id, nextMembers.length)
      })
      .catch((requestError) =>
        setError(requestError instanceof Error ? requestError.message : 'Không thể tải thành viên dự án.'),
      )
      .finally(() => setLoading(false))
  }, [project.id, onMemberCountChange])

  async function addMember(event: FormEvent) {
    event.preventDefault()
    if (!selectedUserId) return
    setSaving(true)
    setError('')
    try {
      await projectMembersApi.create(project.id, {
        userId: selectedUserId,
        permission,
      })
      toast.success('Đã thêm thành viên vào dự án!')
      await reload()
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : 'Không thể thêm thành viên.'
      setError(msg)
      toast.error(msg)
    } finally {
      setSaving(false)
    }
  }

  async function changePermission(member: ProjectMember, nextPermission: ProjectPermission) {
    setError('')
    try {
      const updated = await projectMembersApi.update(project.id, member.id, nextPermission)
      setMembers((items) => items.map((item) => (item.id === updated.id ? updated : item)))
      toast.success(`Đã cập nhật quyền cho ${member.user.displayName || member.user.email}!`)
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : 'Không thể cập nhật quyền.'
      setError(msg)
      toast.error(msg)
    }
  }

  async function confirmRemoveMember() {
    if (!deletingMember) return
    setIsDeletingMember(true)
    setError('')
    try {
      await projectMembersApi.remove(project.id, deletingMember.id)
      toast.success(`Đã xóa ${deletingMember.user.displayName || deletingMember.user.email} khỏi dự án!`)
      setDeletingMember(null)
      await reload()
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : 'Không thể xóa thành viên.'
      setError(msg)
      toast.error(msg)
    } finally {
      setIsDeletingMember(false)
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

          {error && (
            <p role="alert" className="rounded-xl border border-rose-800/60 bg-rose-950/40 p-3 text-sm text-rose-300">
              {error}
            </p>
          )}

          <form
            onSubmit={addMember}
            className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[1fr_140px_auto] items-center dark:border-slate-800 dark:bg-[#09101d]"
          >
            {candidates.length ? (
              <Select value={selectedUserId} onValueChange={setSelectedUserId} disabled={saving}>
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
              <p className="p-5 text-sm text-slate-500 dark:text-slate-400 text-center">{t('projectMembers.loading')}</p>
            ) : members.length === 0 ? (
              <p className="p-5 text-sm text-slate-500 dark:text-slate-400 text-center">{t('projectMembers.empty')}</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {members.map((member) => {
                  const isOwner = member.userId === project.ownerId
                  return (
                    <div
                      key={member.id}
                      className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="rounded-full bg-blue-100 text-blue-600 dark:bg-blue-950/70 dark:text-blue-400 p-2 shrink-0">
                          <UserRound size={17} />
                        </span>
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
                            {member.user.email} · {member.user.role}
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
            VIEW: {t('projectMembers.permissions.VIEW')} · EDIT: {t('projectMembers.permissions.EDIT')} · ADMIN: {t('projectMembers.permissions.ADMIN')}.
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
