import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import type { RuntimeUserStatus } from '../types/runtime.types'

const STATUS_VARIANT: Record<RuntimeUserStatus, 'active' | 'warning' | 'destructive'> = {
  ACTIVE: 'active',
  PENDING: 'warning',
  LOCKED: 'destructive',
}

/** Status of a runtime account: waiting for approval, active or locked. */
export function RuntimeUserStatusBadge({ status }: { status: RuntimeUserStatus }) {
  const { t } = useTranslation()
  return (
    <Badge variant={STATUS_VARIANT[status]} size="sm">
      {t(`runtime.access.status.${status}`)}
    </Badge>
  )
}
