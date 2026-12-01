import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { CountBadge } from '@/common/components/ui/count-badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/common/components/ui/dropdown-menu'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { getRoleLabel } from '@/utils/role-label'

/** Avatars shown in the stack; more people collapse into a +N chip that opens the list. */
const MAX_STACKED_COLLABORATORS = 3

export interface HeaderCollaborator {
  id: string
  name: string
  initials: string
  role?: string
  isSelf?: boolean
  avatarStyle: CSSProperties
}

const AVATAR_CLASS =
  'relative flex size-8 items-center justify-center rounded-full border-2 border-card text-2xs font-semibold shadow-xs'

function StackAvatar({ person, index }: { person: HeaderCollaborator; index: number }) {
  return (
    <span data-slot="avatar" style={{ zIndex: index + 1, ...person.avatarStyle }} className={AVATAR_CLASS}>
      {person.initials}
      {!person.isSelf && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-card bg-success"
        />
      )}
    </span>
  )
}

/** Everyone with the project open (the signed-in user included): stacked avatars, a list menu past three. */
export function HeaderCollaborators({ collaborators }: { collaborators: HeaderCollaborator[] }) {
  const { t } = useTranslation()
  if (collaborators.length === 0) return null

  const visible = collaborators.slice(0, MAX_STACKED_COLLABORATORS)
  const hidden = collaborators.length - visible.length
  const label = t('designerHeader.onlineUsers', { count: collaborators.length })
  const displayName = (person: HeaderCollaborator) =>
    person.isSelf ? `${person.name} (${t('common.you')})` : person.name
  const roleLabel = (person: HeaderCollaborator) => (person.role ? getRoleLabel(t, person.role) : undefined)

  if (hidden === 0) {
    return (
      <div role="group" aria-label={label} className="flex shrink-0 items-center -space-x-2 px-1">
        {visible.map((person, index) => {
          const role = roleLabel(person)
          return (
            <SimpleTooltip key={person.id} content={role ? `${displayName(person)} · ${role}` : displayName(person)}>
              <span tabIndex={0} className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <StackAvatar person={person} index={index} />
              </span>
            </SimpleTooltip>
          )
        })}
      </div>
    )
  }

  return (
    <DropdownMenu>
      <SimpleTooltip content={label}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="h-9 shrink-0 gap-0 rounded-full px-1 hover:bg-accent"
            aria-label={label}
          >
            <span className="flex items-center -space-x-2" aria-hidden="true">
              {visible.map((person, index) => (
                <StackAvatar key={person.id} person={person} index={index} />
              ))}
              <span data-slot="avatar" className={cn(AVATAR_CLASS, 'z-20 bg-muted text-foreground/80')}>
                +{hidden}
              </span>
            </span>
          </Button>
        </DropdownMenuTrigger>
      </SimpleTooltip>
      <DropdownMenuContent align="end" className="w-60 p-1.5">
        <DropdownMenuLabel className="flex items-center justify-between px-2 py-1 text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('designerHeader.onlineNow')}
          <CountBadge value={collaborators.length} />
        </DropdownMenuLabel>
        <ul className="max-h-64 space-y-0.5 overflow-y-auto pt-1">
          {collaborators.map((person) => {
            const role = roleLabel(person)
            return (
              <li key={person.id} className="flex items-center gap-2.5 rounded-md px-2 py-1.5">
                <span
                  className="flex size-7 shrink-0 items-center justify-center rounded-full text-3xs font-semibold"
                  style={person.avatarStyle}
                >
                  {person.initials}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-foreground">{displayName(person)}</span>
                  {role && <span className="block truncate text-3xs text-muted-foreground">{role}</span>}
                </span>
              </li>
            )
          })}
        </ul>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
