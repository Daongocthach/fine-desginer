import { useMemo, useRef, useState } from 'react'
import { Crown, UserCog, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { Project } from './project.types'
import { getAvatarColor, getOwnerInitials } from './project-defaults'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu'

interface ProjectMembersAvatarGroupProps {
  project: Project
  maxVisible?: number
  canManage?: boolean
  onManageMembers?: (project: Project) => void
  avatarSize?: 'sm' | 'md'
}

export default function ProjectMembersAvatarGroup({
  project,
  maxVisible = 3,
  canManage = false,
  onManageMembers,
  avatarSize = 'md',
}: ProjectMembersAvatarGroupProps) {
  const { t } = useTranslation()
  const [isOpen, setIsOpen] = useState(false)
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleMouseEnter = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    setIsOpen(true)
  }

  const handleMouseLeave = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
    }
    closeTimerRef.current = setTimeout(() => {
      setIsOpen(false)
    }, 180)
  }

  const membersList = useMemo(() => {
    const list: Array<{
      id: string
      name: string
      email: string
      initials: string
      avatarStyle: { bg: string; text: string; border: string }
      isOwner: boolean
      permission?: string
    }> = []

    const ownerId = project.ownerId
    const ownerName = project.owner?.displayName || project.owner?.email || 'Chủ dự án'
    let hasOwner = false

    if (project.members && project.members.length > 0) {
      for (const m of project.members) {
        const isOwner = m.userId === ownerId || m.user?.id === ownerId
        if (isOwner) hasOwner = true
        const name = m.user?.displayName || m.user?.email || 'Thành viên'
        const initials = getOwnerInitials(name)
        list.push({
          id: m.id || m.userId,
          name,
          email: m.user?.email || '',
          initials,
          avatarStyle: getAvatarColor(initials),
          isOwner,
          permission: m.permission,
        })
      }
    }

    if (!hasOwner && project.owner) {
      const initials = getOwnerInitials(ownerName)
      list.unshift({
        id: `owner-${ownerId}`,
        name: ownerName,
        email: project.owner.email || '',
        initials,
        avatarStyle: getAvatarColor(initials),
        isOwner: true,
        permission: 'ADMIN',
      })
    }

    // Always sort so owner is first
    list.sort((a, b) => (b.isOwner ? 1 : 0) - (a.isOwner ? 1 : 0))
    return list
  }, [project])

  const visibleMembers = membersList.slice(0, maxVisible)
  const overflowCount = Math.max(0, membersList.length - maxVisible)

  const sizeClasses =
    avatarSize === 'sm'
      ? {
          wrapper: 'h-6 w-6 text-[9px] border',
          crown: '-top-1 -right-0.5 h-3 w-3',
          crownIcon: 7,
          overflow: 'h-6 w-6 text-[9px] border',
        }
      : {
          wrapper: 'h-7 w-7 text-[10px] border-2',
          crown: '-top-1.5 -right-1 h-3.5 w-3.5',
          crownIcon: 8,
          overflow: 'h-7 w-7 text-[10px] border-2',
        }

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <div
          role="button"
          tabIndex={0}
          aria-label={t('projects.members.title', 'Thành viên')}
          className="inline-flex items-center -space-x-1.5 py-0.5 cursor-pointer outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-blue-500 rounded-full"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
          onClick={(e) => {
            e.stopPropagation()
            setIsOpen((prev) => !prev)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              e.stopPropagation()
              setIsOpen((prev) => !prev)
            }
          }}
        >
          {visibleMembers.map((member) => (
            <div key={member.id} className="relative inline-block transition-transform hover:z-20 hover:scale-105">
              <div
                className={`flex ${sizeClasses.wrapper} items-center justify-center rounded-full border-white font-semibold shadow-xs dark:border-[#0b1324] ${member.avatarStyle.bg} ${member.avatarStyle.text}`}
                title={member.isOwner ? `${member.name} (${t('projects.members.owner', 'Chủ sở hữu')})` : member.name}
              >
                {member.initials}
              </div>
              {member.isOwner && (
                <span
                  title={t('projects.members.owner', 'Chủ sở hữu')}
                  className={`absolute ${sizeClasses.crown} z-10 flex items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-xs ring-1 ring-white dark:ring-[#0b1324]`}
                >
                  <Crown size={sizeClasses.crownIcon} className="fill-amber-950 stroke-[2.5]" />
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
        </div>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="w-64 p-2 shadow-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f172a] rounded-xl z-50"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-2 py-1.5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 mb-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <Users size={13} className="text-slate-500" />
            <span>{t('projects.members.listTitle', 'Thành viên dự án')}</span>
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
              <div className="relative shrink-0">
                <div
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-semibold ${m.avatarStyle.bg} ${m.avatarStyle.text}`}
                >
                  {m.initials}
                </div>
                {m.isOwner && (
                  <span
                    title={t('projects.members.owner', 'Chủ sở hữu')}
                    className="absolute -top-1 -right-0.5 z-10 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400 text-amber-950 shadow-xs ring-1 ring-white dark:ring-[#0f172a]"
                  >
                    <Crown size={8} className="fill-amber-950 stroke-[2.5]" />
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">{m.name}</span>
                  {m.isOwner && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/60 px-1 py-0.2 rounded shrink-0">
                      <Crown size={9} className="fill-amber-500" />
                      {t('projects.members.owner', 'Chủ sở hữu')}
                    </span>
                  )}
                </div>
                {m.email && <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{m.email}</div>}
              </div>
            </div>
          ))}
        </div>

        {canManage && onManageMembers && (
          <>
            <DropdownMenuSeparator className="my-1" />
            <DropdownMenuItem
              onClick={() => {
                setIsOpen(false)
                onManageMembers(project)
              }}
              className="flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400 cursor-pointer focus:text-blue-700 focus:bg-blue-50 dark:focus:bg-blue-950/40 rounded-lg px-2 py-1.5"
            >
              <UserCog size={14} />
              <span>{t('projects.actions.members', 'Quản lý thành viên')}</span>
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
