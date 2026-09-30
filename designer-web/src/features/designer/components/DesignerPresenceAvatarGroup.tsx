import { Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ProjectPresenceUser } from '@/api/project-presence.api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { getAvatarColor, getOwnerInitials } from '@/features/projects/project-defaults'

interface DesignerPresenceAvatarGroupProps {
  users: ProjectPresenceUser[]
  maxVisible?: number
}

export default function DesignerPresenceAvatarGroup({ users, maxVisible = 3 }: DesignerPresenceAvatarGroupProps) {
  const { t } = useTranslation()
  if (!users.length) return null

  const people = users.map((user) => {
    const name = user.displayName || user.username
    const initials = getOwnerInitials(name)
    return { ...user, name, initials, avatarStyle: getAvatarColor(initials) }
  })
  const visible = people.slice(0, maxVisible)
  const overflow = Math.max(0, people.length - maxVisible)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="h-9 -space-x-2 rounded-full px-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label={t('designerHeader.onlineUsers', { count: people.length })}
        >
          {visible.map((person) => (
            <span
              key={person.presenceId}
              title={person.name}
              className={`relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[10px] font-semibold shadow-xs dark:border-[#080e1a] ${person.avatarStyle.bg} ${person.avatarStyle.text}`}
            >
              {person.initials}
              <span className="absolute right-0 bottom-0 h-2 w-2 rounded-full border border-white bg-emerald-500 dark:border-[#080e1a]" />
            </span>
          ))}
          {overflow > 0 && (
            <span className="relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-100 text-[10px] font-bold text-slate-700 shadow-xs dark:border-[#080e1a] dark:bg-slate-800 dark:text-slate-200">
              +{overflow}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 p-2">
        <div className="mb-1 flex items-center justify-between border-b border-border px-2 py-1.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold">
            <Users size={13} className="text-emerald-500" />
            {t('designerHeader.onlineNow')}
          </span>
          <Badge variant="outline" className="h-5 px-1.5 text-[10px]">
            {people.length}
          </Badge>
        </div>
        <div className="max-h-60 space-y-1 overflow-y-auto">
          {people.map((person) => (
            <div key={person.presenceId} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted">
              <span
                className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${person.avatarStyle.bg} ${person.avatarStyle.text}`}
              >
                {person.initials}
                <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-background bg-emerald-500" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium">{person.name}</span>
                <span className="block truncate text-[11px] text-muted-foreground">@{person.username}</span>
              </span>
            </div>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
