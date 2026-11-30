import { useTranslation } from 'react-i18next'
import { Trash2 } from 'lucide-react'
import { Badge, type BadgeProps } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Label } from '@/common/components/ui/label'
import { Switch } from '@/common/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/common/components/ui/select'
import { toast } from '@/common/components/ui/sonner'
import { getErrorMessage } from '@/services/api'
import { getAvatarStyle, getSingleInitial } from '@/utils/avatar.utils'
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
        const initial = getSingleInitial(name)
        return (
          <div
            key={member.id}
            className="flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                style={getAvatarStyle(initial)}
              >
                {initial}
              </span>
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-sm font-medium leading-snug text-foreground">{name}</span>
                  {isOwner && (
                    <Badge variant="primary" shape="soft">
                      {t('projectMembers.ownerBadge')}
                    </Badge>
                  )}
                </div>
                <div className="truncate text-xs text-muted-foreground">@{member.user.username}</div>
              </div>
            </div>
            {isOwner ? null : !editable ? (
              <MemberPermissionBadges member={member} />
            ) : (
              <div className="flex shrink-0 items-center gap-3">
                <Label className="flex cursor-pointer items-center gap-2 text-xs font-normal leading-normal text-muted-foreground">
                  <Switch
                    checked={member.permission === 'ADMIN' || member.canManageMembers}
                    disabled={member.permission === 'ADMIN' || updateMember.isPending}
                    onCheckedChange={(checked) => void changeManage(member, checked)}
                    aria-label={t('projectMembers.canManageMembersAria', { name })}
                  />
                  <span aria-hidden="true">{t('projectMembers.canManageMembersShort')}</span>
                </Label>
                <Select
                  value={member.permission}
                  disabled={updateMember.isPending}
                  onValueChange={(value) => void changePermission(member, value as ProjectPermission)}
                >
                  <SelectTrigger
                    aria-label={`${t('projectMembers.permissionLabel')}: ${name}`}
                    className="h-9 w-44 text-xs"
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
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => onRemove(member)}
                  aria-label={t('projectMembers.deleteAria', { username: member.user.username })}
                  className="h-8 w-8 rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 size={16} />
                </Button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Read-only permission labels (shown to member managers who cannot edit). */
function MemberPermissionBadges({ member }: { member: ProjectMember }) {
  const { t } = useTranslation()
  const variant: BadgeProps['variant'] =
    member.permission === 'ADMIN' ? 'primary' : member.permission === 'EDIT' ? 'violet' : 'offline'
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      <Badge variant={variant} shape="soft">
        {t(`projectMembers.permissions.${member.permission}`)}
      </Badge>
      {member.canManageMembers && member.permission !== 'ADMIN' && (
        <Badge variant="offline" shape="soft">
          {t('projectMembers.canManageMembersShort')}
        </Badge>
      )}
    </div>
  )
}
