import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { ROLES } from '@/features/auth/constants'
import type { UserRole, UserStatus } from '@/types/user.types'
import { cn } from '@/utils/cn'
import { getRoleLabel } from '@/utils/role-label'

export function UserRoleBadge({ role }: { role: UserRole }) {
  const { t } = useTranslation()
  const variant =
    role === ROLES.admin
      ? 'default'
      : role === ROLES.engineer
        ? 'info'
        : role === ROLES.operator
          ? 'warning'
          : 'secondary'
  return <Badge variant={variant}>{getRoleLabel(t, role)}</Badge>
}

export function UserStatusBadge({ status }: { status: UserStatus }) {
  const { t } = useTranslation()
  const active = status === 'ACTIVE'
  return (
    <Badge variant={active ? 'active' : 'offline'}>
      <span
        aria-hidden="true"
        className={cn('w-1.5 h-1.5 rounded-full', active ? 'bg-success' : 'bg-muted-foreground')}
      />
      <span>{active ? t('users.active') : t('users.inactive')}</span>
    </Badge>
  )
}
