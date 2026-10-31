import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Spinner } from '@/common/components/ui/spinner'
import type { ReleaseStatus } from '../../types'

const VARIANT: Record<ReleaseStatus, 'info' | 'active' | 'destructive' | 'offline' | 'warning'> = {
  QUEUED: 'warning',
  BUILDING: 'info',
  READY: 'active',
  FAILED: 'destructive',
  LEGACY: 'offline',
}

export function ReleaseStatusBadge({ status }: { status: ReleaseStatus }) {
  const { t } = useTranslation()
  const pending = status === 'QUEUED' || status === 'BUILDING'
  return (
    <Badge variant={VARIANT[status]} shape="pill">
      {pending && <Spinner size={11} className="size-[11px]" />}
      {t(`projects.releases.statuses.${status}`)}
    </Badge>
  )
}
