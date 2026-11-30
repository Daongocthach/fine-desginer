import { useTranslation } from 'react-i18next'
import { Badge, type BadgeProps } from '@/common/components/ui/badge'
import { StatusBadge } from '@/common/components/ui/status-badge'
import { ROLES } from '@/features/auth/constants'
import type { UserRole, UserStatus } from '@/types/user.types'
import { getRoleLabel } from '@/utils/role-label'

/** Role label: blue for administrators, violet for engineers, grey for the other roles. */
export function UserRoleBadge({ role, name }: { role: UserRole; name?: string }) {
  const { t } = useTranslation()
  const variant: BadgeProps['variant'] =
    role === ROLES.admin ? 'primary' : role === ROLES.engineer ? 'violet' : 'offline'
  return (
    <Badge variant={variant} shape="soft">
      {getRoleLabel(t, role, name)}
    </Badge>
  )
}

/** Active (green) or locked (red) label. */
export function UserStatusBadge({ status }: { status: UserStatus }) {
  const { t } = useTranslation()
  const active = status === 'ACTIVE'
  return <StatusBadge tone={active ? 'ok' : 'bad'} label={active ? t('users.active') : t('users.inactive')} />
}
