import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Users } from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { CountBadge } from '@/common/components/ui/count-badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { getRoleLabel } from '@/utils/role-label'

/** Collaborator avatars shown in the stack before the +N chip. */
const MAX_STACKED_COLLABORATORS = 3

export interface HeaderCollaborator {
  id: string
  name: string
  initials: string
  role?: string
  avatarStyle: CSSProperties
}

const AVATAR_CLASS =
  'relative flex size-8 items-center justify-center rounded-full border-2 border-card text-2xs font-semibold shadow-xs'

/** Other people editing this project: stacked avatars that open the online list. Hidden when alone. */
export function HeaderCollaborators({ collaborators }: { collaborators: HeaderCollaborator[] }) {
  const { t } = useTranslation()
  if (collaborators.length === 0) return null

  const visible = collaborators.slice(0, MAX_STACKED_COLLABORATORS)
  const hidden = collaborators.length - visible.length
  const onlineCount = collaborators.length + 1

  return (
    <DropdownMenu>
      <SimpleTooltip content={collaborators.map((person) => person.name).join(', ')}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="h-9 shrink-0 gap-0 rounded-full px-1 hover:bg-accent"
            aria-label={t('designerHeader.onlineUsers', { count: onlineCount })}
          >
            <span className="flex items-center -space-x-2" aria-hidden="true">
              {visible.map((person, index) => (
                <span
                  key={person.id}
                  data-slot="avatar"
                  style={{ zIndex: 20 - index, ...person.avatarStyle }}
                  className={AVATAR_CLASS}
                >
                  {person.initials}
                  {index === visible.length - 1 && hidden === 0 && (
                    <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-card bg-success" />
                  )}
                </span>
              ))}
              {hidden > 0 && (
                <span data-slot="avatar" className={`${AVATAR_CLASS} z-0 bg-muted text-foreground/80`}>
                  +{hidden}
                </span>
              )}
            </span>
          </Button>
        </DropdownMenuTrigger>
      </SimpleTooltip>
      <DropdownMenuContent align="end" className="w-60 p-1.5">
        <DropdownMenuLabel className="flex items-center justify-between px-2 py-1 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Users size={12} className="text-success" />
            {t('designerHeader.onlineNow')}
          </span>
          <CountBadge value={onlineCount} />
        </DropdownMenuLabel>
        <div className="max-h-56 space-y-0.5 overflow-y-auto pt-1">
          {collaborators.map((person) => (
            <div key={person.id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-xs">
              <span
                className="relative flex size-7 shrink-0 items-center justify-center rounded-full text-3xs font-semibold"
                style={person.avatarStyle}
              >
                {person.initials}
                <span className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-success ring-1 ring-popover" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium text-foreground">{person.name}</span>
                {person.role && (
                  <Badge variant="offline" className="mt-0.5">
                    {getRoleLabel(t, person.role)}
                  </Badge>
                )}
              </span>
            </div>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
