import { Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ProjectPresenceUser } from '@/features/designer/types'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/common/components/ui/dropdown-menu'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { getAvatarStyle, getInitials } from '@/utils/avatar.utils'

interface DesignerPresenceAvatarGroupProps {
  users: ProjectPresenceUser[]
  maxVisible?: number
}

export function DesignerPresenceAvatarGroup({ users, maxVisible = 3 }: DesignerPresenceAvatarGroupProps) {
  const { t } = useTranslation()
  if (!users.length) return null

  const people = users.map((user) => {
    const name = user.displayName || user.username
    const initials = getInitials(name)
    return { ...user, name, initials, avatarStyle: getAvatarStyle(initials) }
  })
  const visible = people.slice(0, maxVisible)
  const overflow = Math.max(0, people.length - maxVisible)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="h-9 -space-x-2 rounded-full px-1.5 hover:bg-accent"
          aria-label={t('designerHeader.onlineUsers', { count: people.length })}
        >
          {visible.map((person) => (
            <SimpleTooltip key={person.presenceId} content={person.name}>
              <span
                className="relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-background text-3xs font-semibold shadow-xs"
                style={person.avatarStyle}
              >
                {person.initials}
                <span className="absolute right-0 bottom-0 h-2 w-2 rounded-full border border-background bg-success" />
              </span>
            </SimpleTooltip>
          ))}
          {overflow > 0 && (
            <span className="relative z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 border-background bg-muted text-3xs font-bold text-foreground/80 shadow-xs">
              +{overflow}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64 p-2">
        <div className="mb-1 flex items-center justify-between border-b border-border px-2 py-1.5">
          <span className="flex items-center gap-1.5 text-xs font-semibold">
            <Users size={13} className="text-success" />
            {t('designerHeader.onlineNow')}
          </span>
          <Badge variant="outline" className="h-5 px-1.5 text-3xs">
            {people.length}
          </Badge>
        </div>
        <div className="max-h-60 space-y-1 overflow-y-auto">
          {people.map((person) => (
            <div key={person.presenceId} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-accent">
              <span
                className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                style={person.avatarStyle}
              >
                {person.initials}
                <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-background bg-success" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium">{person.name}</span>
                <span className="block truncate text-2xs text-muted-foreground">@{person.username}</span>
              </span>
            </div>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
