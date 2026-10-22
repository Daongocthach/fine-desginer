import { useTranslation } from 'react-i18next'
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
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium select-none border transition-colors',
        isRunning
          ? 'bg-emerald-50 text-emerald-600 border-emerald-200/50 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800/40'
          : 'bg-slate-100 text-slate-600 border-slate-200/60 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700/60',
        className,
      )}
    >
      <span
        className={cn('h-1.5 w-1.5 rounded-full shrink-0', isRunning ? 'bg-emerald-500' : 'bg-slate-400')}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  )
}
