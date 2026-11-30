import { UserMinus } from 'lucide-react'
import { buttonVariants } from '@/common/components/ui/button'
import { useState } from 'react'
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
import { ErrorBanner } from '@/common/components/feedback/ErrorBanner'
import { LoadingState } from '@/common/components/feedback/LoadingState'
import { Dialog } from '@/common/components/ui/dialog'
import { FormDialogContent } from '@/common/components/ui/form-dialog'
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
        <FormDialogContent
          title={t('projectMembers.title')}
          description={project.code ? `${project.name} · ${project.code}` : project.name}
          className="max-w-3xl"
        >
          {membersQuery.isError && (
            <ErrorBanner message={getErrorMessage(membersQuery.error, t('projectMembers.loadError'))} />
          )}

          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-foreground">{t('projectMembers.addTitle')}</h3>
            <AddMemberForm
              projectId={project.id}
              maxPermission={isProjectAdmin ? 'ADMIN' : project.accessPermission}
              canGrantMemberManagement={isProjectAdmin}
            />
          </section>

          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              {t('projectMembers.listTitle')}
              {members.length > 0 && (
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
                  {members.length}
                </span>
              )}
            </h3>
            {membersQuery.isLoading ? (
              <LoadingState message={t('projectMembers.loading')} className="min-h-[160px] p-6" />
            ) : members.length === 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
                {t('projectMembers.empty')}
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border">
                <MemberList
                  project={project}
                  members={members}
                  onRemove={setDeletingMember}
                  editable={isProjectAdmin}
                />
              </div>
            )}
          </section>
        </FormDialogContent>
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
              <UserMinus size={16} aria-hidden="true" />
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
