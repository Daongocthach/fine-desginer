import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { StatusBadge } from '@/common/components/ui/status-badge'
import { ROLES } from '@/features/auth/constants'
import type { UserRole, UserStatus } from '@/types/user.types'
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
  return <StatusBadge tone={active ? 'ok' : 'muted'} label={active ? t('users.active') : t('users.inactive')} />
}
