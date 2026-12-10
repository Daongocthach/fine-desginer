import { useTranslation } from 'react-i18next'
import { Crown, MoreHorizontal, Trash2 } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/common/components/ui/avatar'
import { Badge, type BadgeProps } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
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

/** Clean borderless member rows with aligned right-side role controls. */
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
    <div className="space-y-0.5">
      {members.map((member) => {
        const isOwner = member.userId === project.ownerId
        const name = member.user.displayName || member.user.username || t('projects.members.member')
        const initial = getSingleInitial(name)
        const canInviteOthers = member.permission === 'ADMIN' || member.canManageMembers

        return (
          <div
            key={member.id}
            className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-accent/60"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Avatar aria-hidden="true" className="size-9 shrink-0">
                <AvatarFallback className="text-xs font-semibold" style={getAvatarStyle(initial)}>
                  {initial}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="truncate text-sm font-medium leading-snug text-foreground">{name}</span>
                  {!isOwner && editable && member.canManageMembers && member.permission !== 'ADMIN' && (
                    <Badge variant="outline" shape="soft" className="text-2xs">
                      {t('projectMembers.canManageMembersShort')}
                    </Badge>
                  )}
                </div>
                <div className="truncate text-xs text-muted-foreground">@{member.user.username}</div>
              </div>
            </div>

            {isOwner ? (
              <Badge variant="primary" shape="soft" className="shrink-0">
                <Crown size={12} aria-hidden="true" />
                {t('projectMembers.ownerBadge')}
              </Badge>
            ) : !editable ? (
              <MemberPermissionBadges member={member} />
            ) : (
              <div className="flex shrink-0 items-center gap-1">
                <Select
                  value={member.permission}
                  disabled={updateMember.isPending}
                  onValueChange={(value) => void changePermission(member, value as ProjectPermission)}
                >
                  <SelectTrigger
                    aria-label={`${t('projectMembers.permissionLabel')}: ${name}`}
                    className="h-8 w-36 border-transparent bg-transparent text-xs shadow-none hover:border-border hover:bg-background focus:border-input focus:bg-background"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent align="end" className="text-xs">
                    {PROJECT_PERMISSIONS.map((item) => (
                      <SelectItem key={item} value={item}>
                        {t(`projectMembers.permissions.${item}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={updateMember.isPending}
                      aria-label={`${t('common.actions')}: ${name}`}
                      className="text-muted-foreground"
                    >
                      <MoreHorizontal size={16} aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuCheckboxItem
                      checked={canInviteOthers}
                      disabled={member.permission === 'ADMIN' || updateMember.isPending}
                      onCheckedChange={(checked) => void changeManage(member, checked === true)}
                    >
                      {t('projectMembers.canManageMembersShort')}
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => onRemove(member)}
                      className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      <span>{t('projectMembers.deleteModal.confirm')}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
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
    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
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
