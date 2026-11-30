import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { cn } from '@/utils/cn'

interface ProjectStatusBadgeProps {
  status?: string
  isDraft?: boolean
  className?: string
  /** `soft`: borderless tinted label used in the projects list (needs the `.projects-ui` palette). */
  appearance?: 'outline' | 'soft'
}

export function ProjectStatusBadge({ status, isDraft, className, appearance = 'outline' }: ProjectStatusBadgeProps) {
  const { t } = useTranslation()
  const rawStatus = (status || '').toUpperCase()
  const isRunning = rawStatus === 'RUNNING'
  const draft = isDraft || rawStatus === 'DRAFT'
  const soft = appearance === 'soft'

  let label = t('projects.status.stopped')
  if (isRunning) {
    label = t('projects.status.running')
  } else if (draft) {
    label = t('projects.status.draft')
  }

  if (soft) {
    const tone = isRunning
      ? 'bg-pj-ok-bg text-pj-ok'
      : draft
        ? 'bg-pj-draft-bg text-pj-draft'
        : 'bg-pj-paused-bg text-pj-paused'
    return (
      <span
        className={cn('inline-flex h-[22px] items-center rounded-full px-2.5 text-xs font-medium', tone, className)}
      >
        {label}
      </span>
    )
  }

  return (
    <Badge variant={isRunning ? 'active' : 'offline'} shape="pill" className={cn('transition-colors', className)}>
      {label}
    </Badge>
  )
}
