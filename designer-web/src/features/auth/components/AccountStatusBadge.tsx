import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import type { UserStatus } from '@/types/user.types'
import { cn } from '@/utils/cn'

/** Active / inactive label with a status dot. */
export function AccountStatusBadge({ status, className }: { status: UserStatus; className?: string }) {
  const { t } = useTranslation()
  const active = status === 'ACTIVE'
  return (
    <Badge variant={active ? 'active' : 'archived'} className={cn('gap-1.5 rounded px-2', className)}>
      <span aria-hidden="true" className={cn('size-1.5 rounded-full', active ? 'bg-success' : 'bg-muted-foreground')} />
      {active ? t('table.active') : t('table.inactive')}
    </Badge>
  )
}
