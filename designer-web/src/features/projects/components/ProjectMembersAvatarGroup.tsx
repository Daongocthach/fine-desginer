import { useMemo } from 'react'
import { Crown, UserCog, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getAvatarColor, getSingleInitial, type AvatarColor } from '@/utils/avatar.utils'
import type { Project } from '../types'
import { Badge } from '@/common/components/ui/badge'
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
      avatarStyle: AvatarColor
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
          avatarStyle: isOwner
            ? { bg: 'bg-purple-600', text: 'text-white', border: 'border-purple-700/50' }
            : getAvatarColor(initials),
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
        avatarStyle: { bg: 'bg-purple-600', text: 'text-white', border: 'border-purple-700/50' },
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
          wrapper: 'h-7 w-7 text-[10px] border-2',
          crown: '-top-1.5 left-1/2 -translate-x-1/2',
          crownIcon: 11,
          overflow: 'h-7 w-7 text-[10px] border-2',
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
        <button
          type="button"
          aria-label={t('projects.members.title')}
          className="inline-flex items-center -space-x-2 pt-1.5 pb-0.5 cursor-pointer outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-blue-500 rounded-full"
          onClick={(e) => e.stopPropagation()}
        >
          {visibleMembers.map((member) => (
            <div key={member.id} className="relative inline-block transition-transform hover:z-20 hover:scale-105">
              <div
                className={`flex ${sizeClasses.wrapper} items-center justify-center rounded-full border-white font-semibold shadow-xs dark:border-[#0b1324] ${member.avatarStyle.bg} ${member.avatarStyle.text}`}
                title={member.isOwner ? `${member.name} (${t('projects.members.owner')})` : member.name}
              >
                {member.initials}
              </div>
              {member.isOwner && (
                <span
                  title={t('projects.members.owner')}
                  className={`absolute ${sizeClasses.crown} z-10 flex items-center justify-center pointer-events-none`}
                >
                  <Crown
                    size={sizeClasses.crownIcon}
                    className="fill-amber-400 text-amber-500 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
                  />
                </span>
              )}
            </div>
          ))}

          {overflowCount > 0 && (
            <div
              className={`relative z-10 flex ${sizeClasses.overflow} items-center justify-center rounded-full border-white bg-slate-100 font-bold text-slate-700 shadow-xs dark:border-[#0b1324] dark:bg-slate-800 dark:text-slate-200 transition-transform hover:scale-105`}
              title={t('projects.members.more', { count: overflowCount })}
            >
              +{overflowCount}
            </div>
          )}
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="w-64 p-2 shadow-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] rounded-xl z-50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-2 py-1.5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 mb-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <Users size={13} className="text-slate-500" />
            <span>{t('projects.members.listTitle')}</span>
          </div>
          <Badge variant="outline" className="text-[10px] h-4.5 px-1.5 font-mono">
            {membersList.length}
          </Badge>
        </div>

        <div className="max-h-60 overflow-y-auto space-y-1 py-0.5">
          {membersList.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              <div className="relative shrink-0 pt-1.5">
                <div
                  className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold ${m.avatarStyle.bg} ${m.avatarStyle.text}`}
                >
                  {m.initials}
                </div>
                {m.isOwner && (
                  <span
                    title={t('projects.members.owner')}
                    className="absolute top-0 left-1/2 -translate-x-1/2 z-10 flex items-center justify-center pointer-events-none"
                  >
                    <Crown
                      size={12}
                      className="fill-amber-400 text-amber-500 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]"
                    />
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">{m.name}</span>
                  {m.isOwner && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 px-1 py-0.2 rounded shrink-0">
                      <Crown size={9} className="fill-amber-500" />
                      {t('projects.members.owner')}
                    </span>
                  )}
                </div>
                {m.username && (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{m.username}</div>
                )}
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
              className="flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400 cursor-pointer focus:text-blue-700 focus:bg-blue-50 dark:focus:bg-blue-950/40 rounded-lg px-2 py-1.5"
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
