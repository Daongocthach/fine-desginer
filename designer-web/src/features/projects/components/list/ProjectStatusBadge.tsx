import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { cn } from '@/utils/cn'

interface ProjectStatusBadgeProps {
  status?: string
  isDraft?: boolean
  className?: string
  /** `soft`: borderless tinted pill used in the projects list. */
  appearance?: 'outline' | 'soft'
}

export function ProjectStatusBadge({ status, isDraft, className, appearance = 'outline' }: ProjectStatusBadgeProps) {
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
      className={cn(
        'transition-colors',
        appearance === 'soft' && 'border-transparent dark:border-transparent',
        appearance === 'soft' && !isRunning && 'bg-muted',
        className,
      )}
    >
      {label}
    </Badge>
  )
}
