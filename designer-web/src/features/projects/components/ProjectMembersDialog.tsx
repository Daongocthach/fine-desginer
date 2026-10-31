import { buttonVariants } from '@/common/components/ui/button'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Users } from 'lucide-react'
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
import { Alert, AlertDescription } from '@/common/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/common/components/ui/dialog'
import { toast } from '@/common/components/ui/sonner'
import { selectCurrentUser, useAuthStore } from '@/providers/auth/authStore'
import { getErrorMessage } from '@/services/api'
import { useProjectMembers, useRemoveProjectMember } from '../hooks/useProjectMembers'
import type { Project, ProjectMember } from '../types'
import { canManageProject } from '../utils/project-list.utils'
import { AddMemberForm } from './members/AddMemberForm'
import { MemberList } from './members/MemberList'

interface ProjectMembersDialogProps {
  project: Project
  onClose: () => void
}

export function ProjectMembersDialog({ project, onClose }: ProjectMembersDialogProps) {
  const { t } = useTranslation()
  const membersQuery = useProjectMembers(project.id)
  const removeMember = useRemoveProjectMember(project.id)
  const [deletingMember, setDeletingMember] = useState<ProjectMember | null>(null)
  const members = membersQuery.data ?? []
  const user = useAuthStore(selectCurrentUser)
  // Project ADMINs manage everything; a member manager only adds people up to their own permission.
  const isProjectAdmin = canManageProject(user, project)

  const confirmRemoveMember = async () => {
    if (!deletingMember) return
    const name = deletingMember.user.displayName || deletingMember.user.username
    try {
      await removeMember.mutateAsync(deletingMember.id)
      toast.success(t('projectMembers.toast.removed', { name }))
      setDeletingMember(null)
    } catch (error) {
      toast.error(getErrorMessage(error, t('projectMembers.toast.removeFailed')))
    }
  }

  return (
    <>
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Users size={20} className="text-primary" aria-hidden="true" />
              <span>{t('projectMembers.title')}</span>
            </DialogTitle>
            <DialogDescription>
              {project.name} {project.code && `· ${project.code}`}
            </DialogDescription>
          </DialogHeader>

          {membersQuery.isError && (
            <Alert variant="destructive" className="rounded-md p-3">
              <AlertDescription className="text-sm">
                {getErrorMessage(membersQuery.error, t('projectMembers.loadError'))}
              </AlertDescription>
            </Alert>
          )}

          <AddMemberForm
            projectId={project.id}
            maxPermission={isProjectAdmin ? 'ADMIN' : project.accessPermission}
            canGrantMemberManagement={isProjectAdmin}
          />

          <div className="overflow-hidden rounded-md border border-border bg-card">
            {membersQuery.isLoading ? (
              <p className="p-5 text-sm text-muted-foreground text-center" role="status">
                {t('projectMembers.loading')}
              </p>
            ) : members.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground text-center">{t('projectMembers.empty')}</p>
            ) : (
              <MemberList project={project} members={members} onRemove={setDeletingMember} editable={isProjectAdmin} />
            )}
          </div>

          <p className="text-xs text-muted-foreground">
            VIEW: {t('projectMembers.permissions.VIEW')} · EDIT: {t('projectMembers.permissions.EDIT')} · ADMIN:{' '}
            {t('projectMembers.permissions.ADMIN')}. {t('projectMembers.manageHint')}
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
            <AlertDialogCancel disabled={removeMember.isPending}>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault()
                void confirmRemoveMember()
              }}
              disabled={removeMember.isPending}
              className={buttonVariants({ variant: 'destructive' })}
            >
              {removeMember.isPending
                ? t('projectMembers.deleteModal.deleting')
                : t('projectMembers.deleteModal.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
