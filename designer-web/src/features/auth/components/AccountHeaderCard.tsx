import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Card } from '@/common/components/ui/card'
import type { User } from '@/types/user.types'
import { getInitials } from '@/utils/avatar.utils'
import { getRoleLabel } from '@/utils/role-label'
import { AccountStatusBadge } from './AccountStatusBadge'

/** Top card of the account page: avatar, name, role and status badges, username. */
export function AccountHeaderCard({ user }: { user: User }) {
  const { t } = useTranslation()
  const displayName = user.displayName || user.username

  return (
    <Card className="flex items-center gap-4 p-6">
      <div
        aria-hidden="true"
        className="flex size-16 shrink-0 items-center justify-center rounded-full border-2 border-card bg-primary/10 text-xl font-bold text-primary shadow-xs"
      >
        {getInitials(displayName, '?')}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="truncate text-lg font-bold text-foreground">{displayName}</h2>
          <Badge variant="primary" className="rounded px-2 text-2xs">
            {getRoleLabel(t, user.role)}
          </Badge>
          <AccountStatusBadge status={user.status} className="text-2xs" />
        </div>
        <p className="mt-0.5 text-pj-body font-medium text-muted-foreground">@{user.username}</p>
      </div>
    </Card>
  )
}
