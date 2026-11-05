import { useTranslation } from 'react-i18next'
import { StatusBadge, type StatusBadgeTone } from '@/common/components/ui/status-badge'
import type { ReleaseStatus } from '../../types'

const STATUS_TONE: Record<ReleaseStatus, StatusBadgeTone> = {
  QUEUED: 'warn',
  BUILDING: 'info',
  READY: 'ok',
  FAILED: 'bad',
  LEGACY: 'muted',
}

export function ReleaseStatusBadge({ status }: { status: ReleaseStatus }) {
  const { t } = useTranslation()
  const pending = status === 'QUEUED' || status === 'BUILDING'
  return <StatusBadge tone={STATUS_TONE[status]} loading={pending} label={t(`projects.releases.statuses.${status}`)} />
}
