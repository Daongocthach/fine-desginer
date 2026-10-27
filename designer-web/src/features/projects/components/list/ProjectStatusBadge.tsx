import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { cn } from '@/utils/cn'

interface ProjectStatusBadgeProps {
  status?: string
  isDraft?: boolean
  className?: string
}

export function ProjectStatusBadge({ status, isDraft, className }: ProjectStatusBadgeProps) {
  const { t } = useTranslation()
  const rawStatus = (status || '').toUpperCase()
  const isRunning = rawStatus === 'RUNNING'
  const draft = isDraft || rawStatus === 'DRAFT'

  let label = t('projects.status.stopped')
  if (isRunning) {
    label = t('projects.status.running')
  } else if (draft) {
    label = t('projects.status.draft')
  }

  return (
    <Badge
      variant={isRunning ? 'active' : 'offline'}
      shape="pill"
      className={cn('px-2.5 transition-colors', className)}
    >
      <span
        className={cn('h-1.5 w-1.5 rounded-full shrink-0', isRunning ? 'bg-success' : 'bg-muted-foreground/70')}
        aria-hidden="true"
      />
      <span>{label}</span>
    </Badge>
  )
}
