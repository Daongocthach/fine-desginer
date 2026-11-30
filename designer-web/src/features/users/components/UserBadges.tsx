import { useTranslation } from 'react-i18next'
import { ROLES } from '@/features/auth/constants'
import type { UserRole, UserStatus } from '@/types/user.types'
import { cn } from '@/utils/cn'
import { getRoleLabel } from '@/utils/role-label'

const SOFT_BADGE = 'inline-flex h-[22px] items-center whitespace-nowrap rounded-md px-2 text-xs font-medium'

/** Role label: blue for administrators, violet for engineers, grey for the other roles (needs `.projects-ui`). */
export function UserRoleBadge({ role, name }: { role: UserRole; name?: string }) {
  const { t } = useTranslation()
  const tone =
    role === ROLES.admin
      ? 'bg-pj-accent-soft text-pj-accent'
      : role === ROLES.engineer
        ? 'bg-pj-paused-bg text-pj-paused'
        : 'bg-pj-draft-bg text-pj-draft'
  return <span className={cn(SOFT_BADGE, tone)}>{getRoleLabel(t, role, name)}</span>
}

/** Active (green) or locked (red) label (needs `.projects-ui`). */
export function UserStatusBadge({ status }: { status: UserStatus }) {
  const { t } = useTranslation()
  const active = status === 'ACTIVE'
  return (
    <span className={cn(SOFT_BADGE, active ? 'bg-pj-ok-bg text-pj-ok' : 'bg-destructive/10 text-destructive')}>
      {active ? t('users.active') : t('users.inactive')}
    </span>
  )
}
