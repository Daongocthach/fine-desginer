import { useMemo, type CSSProperties } from 'react'
import { Crown, UserCog, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { avatarColorStyle, getAvatarStyle, getSingleInitial, OWNER_AVATAR_COLOR } from '@/utils/avatar.utils'
import type { Project } from '../types'
import { Avatar, AvatarFallback, AvatarGroup } from '@/common/components/ui/avatar'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/common/components/ui/dropdown-menu'

interface ProjectMembersAvatarGroupProps {
  project: Project
  maxVisible?: number
  canManage?: boolean
  onManageMembers?: (project: Project) => void
  avatarSize?: 'sm' | 'md'
}

export function ProjectMembersAvatarGroup({
  project,
  maxVisible = 3,
  canManage = false,
  onManageMembers,
  avatarSize = 'md',
}: ProjectMembersAvatarGroupProps) {
  const { t } = useTranslation()

  const membersList = useMemo(() => {
    const list: Array<{
      id: string
      name: string
      username: string
      initials: string
      avatarStyle: CSSProperties
      isOwner: boolean
      permission?: string
    }> = []

    const ownerId = project.ownerId
    const ownerName = project.owner?.displayName || project.owner?.username || t('projects.members.owner')
    let hasOwner = false

    if (project.members && project.members.length > 0) {
      for (const m of project.members) {
        const isOwner = m.userId === ownerId || m.user?.id === ownerId
        if (isOwner) hasOwner = true
        const name = m.user?.displayName || m.user?.username || t('projects.members.member')
        const initials = getSingleInitial(name)
        list.push({
          id: m.id || m.userId,
          name,
          username: m.user?.username ? `@${m.user.username}` : '',
          initials,
          avatarStyle: isOwner ? avatarColorStyle(OWNER_AVATAR_COLOR) : getAvatarStyle(initials),
          isOwner,
          permission: m.permission,
        })
      }
    }

    if (!hasOwner && project.owner) {
      const initials = getSingleInitial(ownerName)
      list.unshift({
        id: `owner-${ownerId}`,
        name: ownerName,
        username: project.owner.username ? `@${project.owner.username}` : '',
        initials,
        avatarStyle: avatarColorStyle(OWNER_AVATAR_COLOR),
        isOwner: true,
        permission: 'ADMIN',
      })
    }

    // Always sort so owner is first
    list.sort((a, b) => (b.isOwner ? 1 : 0) - (a.isOwner ? 1 : 0))
    return list
  }, [project, t])

  const visibleMembers = membersList.slice(0, maxVisible)
  const overflowCount = Math.max(0, membersList.length - maxVisible)

  const sizeClasses =
    avatarSize === 'sm'
      ? {
          wrapper: 'h-7 w-7 text-3xs border-2',
          crown: '-top-1.5 left-1/2 -translate-x-1/2',
          crownIcon: 11,
          overflow: 'h-7 w-7 text-3xs border-2',
        }
      : {
          wrapper: 'h-8 w-8 text-xs border-2',
          crown: '-top-2 left-1/2 -translate-x-1/2',
          crownIcon: 13,
          overflow: 'h-8 w-8 text-xs border-2',
        }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={t('projects.members.title')}
          className="h-auto gap-0 rounded-full p-0 pt-1.5 pb-0.5 transition-opacity hover:bg-transparent hover:opacity-90"
          onClick={(e) => e.stopPropagation()}
        >
          <AvatarGroup className="-space-x-2 *:data-[slot=avatar]:ring-0">
            {visibleMembers.map((member) => (
              <div key={member.id} className="relative inline-block transition-transform hover:z-20 hover:scale-105">
                <SimpleTooltip
                  content={member.isOwner ? `${member.name} (${t('projects.members.owner')})` : member.name}
                >
                  <Avatar className={`${sizeClasses.wrapper} border-card shadow-xs`}>
                    <AvatarFallback className="font-semibold" style={member.avatarStyle}>
                      {member.initials}
                    </AvatarFallback>
                  </Avatar>
                </SimpleTooltip>
                {member.isOwner && (
                  <span
                    role="img"
                    aria-label={t('projects.members.owner')}
                    className={`absolute ${sizeClasses.crown} z-10 flex items-center justify-center pointer-events-none`}
                  >
                    <Crown
                      size={sizeClasses.crownIcon}
                      className="fill-warning text-warning drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
                    />
                  </span>
                )}
              </div>
            ))}

            {overflowCount > 0 && (
              <SimpleTooltip content={t('projects.members.more', { count: overflowCount })}>
                <Avatar
                  className={`z-10 ${sizeClasses.overflow} border-card shadow-xs transition-transform hover:scale-105`}
                >
                  <AvatarFallback className="font-bold text-foreground/80">+{overflowCount}</AvatarFallback>
                </Avatar>
              </SimpleTooltip>
            )}
          </AvatarGroup>
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="w-64 p-2 shadow-xl border border-border bg-popover rounded-xl z-50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-2 py-1.5 flex items-center justify-between border-b border-border mb-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Users size={13} className="text-muted-foreground" />
            <span>{t('projects.members.listTitle')}</span>
          </div>
          <Badge variant="outline" className="text-3xs h-4.5 px-1.5 font-mono">
            {membersList.length}
          </Badge>
        </div>

        <div className="max-h-60 overflow-y-auto space-y-1 py-0.5">
          {membersList.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-accent transition-colors"
            >
              <div className="relative shrink-0 pt-1.5">
                <Avatar className="h-8 w-8">
                  <AvatarFallback className="text-xs font-semibold" style={m.avatarStyle}>
                    {m.initials}
                  </AvatarFallback>
                </Avatar>
                {m.isOwner && (
                  <span
                    role="img"
                    aria-label={t('projects.members.owner')}
                    className="absolute top-0 left-1/2 -translate-x-1/2 z-10 flex items-center justify-center pointer-events-none"
                  >
                    <Crown size={12} className="fill-warning text-warning drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]" />
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-foreground truncate">{m.name}</span>
                  {m.isOwner && (
                    <Badge variant="warning" size="sm" className="shrink-0 gap-0.5 rounded-md px-1 font-semibold">
                      <Crown size={9} className="fill-warning" />
                      {t('projects.members.owner')}
                    </Badge>
                  )}
                </div>
                {m.username && <div className="text-2xs text-muted-foreground truncate">{m.username}</div>}
              </div>
            </div>
          ))}
        </div>

        {canManage && onManageMembers && (
          <>
            <DropdownMenuSeparator className="my-1" />
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation()
                onManageMembers(project)
              }}
              className="flex items-center gap-2 text-xs font-medium text-primary cursor-pointer focus:text-primary focus:bg-primary/10 rounded-lg px-2 py-1.5"
            >
              <UserCog size={14} />
              <span>{t('projects.actions.members')}</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
