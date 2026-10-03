import { Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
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
      {pending && <Loader2 size={11} className="animate-spin" aria-hidden="true" />}
      {t(`projects.releases.statuses.${status}`)}
    </Badge>
  )
}
