import { useTranslation } from 'react-i18next'
import { Trash2 } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/common/components/ui/avatar'
import { Button } from '@/common/components/ui/button'
import { Label } from '@/common/components/ui/label'
import { Switch } from '@/common/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { getAvatarStyle, getInitials } from '@/utils/avatar.utils'
import { PROJECT_PERMISSIONS } from '../../constants'
import { useUpdateProjectMember } from '../../hooks/useProjectMembers'
import type { Project, ProjectMember, ProjectPermission } from '../../types'

interface MemberListProps {
  project: Project
  members: readonly ProjectMember[]
  onRemove: (member: ProjectMember) => void
  /** Project ADMINs edit permissions and remove members; member managers only see the list. */
  editable: boolean
}

/** Members with their permission; the owner cannot be changed or removed. */
export function MemberList({ project, members, onRemove, editable }: MemberListProps) {
  const { t } = useTranslation()
  const updateMember = useUpdateProjectMember(project.id)

  const changePermission = async (member: ProjectMember, permission: ProjectPermission) => {
    const name = member.user.displayName || member.user.username
    try {
      await updateMember.mutateAsync({ memberId: member.id, permission })
      toast.success(t('projectMembers.toast.permissionUpdated', { name }))
    } catch (error) {
      toast.error(getErrorMessage(error, t('projectMembers.toast.permissionFailed')))
    }
  }

  const changeManage = async (member: ProjectMember, canManageMembers: boolean) => {
    const name = member.user.displayName || member.user.username
    try {
      await updateMember.mutateAsync({ memberId: member.id, canManageMembers })
      toast.success(t('projectMembers.toastManageUpdated', { name }))
    } catch (error) {
      toast.error(getErrorMessage(error, t('projectMembers.toast.permissionFailed')))
    }
  }

  return (
    <div className="divide-y divide-border">
      {members.map((member) => {
        const isOwner = member.userId === project.ownerId
        const name = member.user.displayName || member.user.username || t('projects.members.member')
        const initials = getInitials(name)
        const avatarStyle = getAvatarStyle(initials)
        return (
          <div
            key={member.id}
            className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between hover:bg-muted/50 transition-colors"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Avatar aria-hidden="true" className="h-9 w-9">
                <AvatarFallback className="text-xs font-semibold" style={avatarStyle}>
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <strong className="block truncate text-sm text-foreground">{name}</strong>
                {(isOwner || !editable) && (
                  <p className="truncate text-xs text-muted-foreground">
                    {t(`projectMembers.permissions.${member.permission}`)}
                    {!isOwner && member.canManageMembers && ` · ${t('projectMembers.canManageMembersShort')}`}
                  </p>
                )}
              </div>
            </div>
            {editable && (
              <div className="flex items-center gap-3">
                {!isOwner && (
                  <Label className="flex cursor-pointer items-center gap-2 text-xs font-normal leading-normal text-foreground/80">
                    <Switch
                      checked={member.permission === 'ADMIN' || member.canManageMembers}
                      disabled={member.permission === 'ADMIN' || updateMember.isPending}
                      onCheckedChange={(checked) => void changeManage(member, checked)}
                      aria-label={t('projectMembers.canManageMembersAria', { name })}
                    />
                    <span aria-hidden="true">{t('projectMembers.canManageMembersShort')}</span>
                  </Label>
                )}
                {!isOwner && (
                  <div className="w-40">
                    <Select
                      value={member.permission}
                      onValueChange={(value) => void changePermission(member, value as ProjectPermission)}
                    >
                      <SelectTrigger
                        aria-label={`${t('projectMembers.permissionLabel')}: ${name}`}
                        className="h-8 text-xs"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="text-xs">
                        {PROJECT_PERMISSIONS.map((item) => (
                          <SelectItem key={item} value={item}>
                            {t(`projectMembers.permissions.${item}`)}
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
                  onClick={() => onRemove(member)}
                  aria-label={t('projectMembers.deleteAria', { username: member.user.username })}
                  className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <Trash2 size={16} className="text-destructive" />
                </Button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
