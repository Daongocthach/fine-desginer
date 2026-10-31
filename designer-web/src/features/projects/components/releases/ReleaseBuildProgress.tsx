import { CheckCircle2, XCircle } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Spinner } from '@/common/components/ui/spinner'
import type { ProjectRelease } from '../../types'

/** Live status of a release build (publish dialog). */
export function ReleaseBuildProgress({ release }: { release: ProjectRelease }) {
  const { t } = useTranslation()
  const { status, version } = release
  if (status === 'READY')
    return (
      <p role="status" className="flex items-start gap-2 text-sm text-success">
        <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
        {release.active
          ? t('projects.publishModal.ready', { version })
          : t('projects.publishModal.readyInactive', { version })}
      </p>
    )
  if (status === 'FAILED')
    return (
      <div role="alert" className="space-y-1 text-sm text-destructive">
        <p className="flex items-start gap-2">
          <XCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          {t('projects.publishModal.failed', { version })}
        </p>
        {release.buildError && (
          <p className="ml-6 break-words rounded-lg bg-destructive/10 px-2 py-1 font-mono text-xs">
            {release.buildError}
          </p>
        )}
      </div>
    )
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <Spinner size={18} className="size-[18px] shrink-0" />
      <span>
        {t('projects.publishModal.version', { version })} ·{' '}
        {status === 'QUEUED' ? t('projects.publishModal.queued') : t('projects.publishModal.building')}
      </span>
    </p>
  )
}
