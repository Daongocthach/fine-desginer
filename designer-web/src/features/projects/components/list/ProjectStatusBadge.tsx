import { useTranslation } from 'react-i18next'
import { StatusBadge, type StatusBadgeTone } from '@/common/components/ui/status-badge'

interface ProjectStatusBadgeProps {
  status?: string
  isDraft?: boolean
  className?: string
}

/** Running (green), draft (grey) or stopped (violet) project label. */
export function ProjectStatusBadge({ status, isDraft, className }: ProjectStatusBadgeProps) {
  const { t } = useTranslation()
  const rawStatus = (status || '').toUpperCase()
  const isRunning = rawStatus === 'RUNNING'
  const draft = isDraft || rawStatus === 'DRAFT'

  let tone: StatusBadgeTone = 'paused'
  let label = t('projects.status.stopped')
  if (isRunning) {
    tone = 'ok'
    label = t('projects.status.running')
  } else if (draft) {
    tone = 'muted'
    label = t('projects.status.draft')
  }

  return <StatusBadge tone={tone} label={label} className={className} />
}
