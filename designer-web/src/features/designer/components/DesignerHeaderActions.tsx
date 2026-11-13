import { useTranslation } from 'react-i18next'
import { Eye, MonitorPlay, Upload } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { formatRuntimeHostPort, runtimePublicUrl } from '@/features/projects/utils'
import { cn } from '@/utils/cn'
import { openScreenPreview } from '../utils/screen-preview.utils'

export interface DesignerHeaderActionsProps {
  screenId?: string
  projectId?: string
  publishedAt?: string | null
  runtimePort?: number | null
  projectStatus?: 'STOPPED' | 'RUNNING'
  canPublish?: boolean
  publishPending?: boolean
  publishDisabled?: boolean
  onPublish?: () => void
  /** Saves pending edits before the preview opens. */
  onBeforePreview?: () => Promise<unknown> | void
}

/**
 * The actions of a design session next to the save status: the published
 * runtime with its running state, preview and publish. Labels show from `xl`.
 */
export function DesignerHeaderActions({
  screenId,
  projectId,
  publishedAt,
  runtimePort,
  projectStatus,
  canPublish = false,
  publishPending = false,
  publishDisabled = false,
  onPublish,
  onBeforePreview,
}: DesignerHeaderActionsProps) {
  const { t } = useTranslation()
  const running = projectStatus === 'RUNNING'
  const runtimeLabel = `${t('designerHeader.runtime')} · ${t(running ? 'designerHeader.runtimeRunning' : 'designerHeader.runtimeStopped')}`

  return (
    <div className="flex items-center gap-1.5 max-md:hidden">
      {projectId && publishedAt && (
        <SimpleTooltip content={runtimeLabel}>
          <Button asChild variant="outline" size="sm" className="h-9 gap-2 px-3 shadow-none">
            <a
              href={runtimePublicUrl({ id: projectId, runtimePort })}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={runtimeLabel}
            >
              <span
                aria-hidden="true"
                className={cn('h-1.5 w-1.5 rounded-full', running ? 'bg-success' : 'bg-muted-foreground/50')}
              />
              <MonitorPlay size={15} aria-hidden="true" />
              <span className="font-mono text-xs max-xl:hidden">
                {runtimePort != null ? formatRuntimeHostPort({ runtimePort }) : t('designerHeader.runtime')}
              </span>
            </a>
          </Button>
        </SimpleTooltip>
      )}
      <SimpleTooltip content={t('designerHeader.preview')}>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-9 gap-2 px-3 shadow-none"
          disabled={!screenId}
          onClick={() => screenId && openScreenPreview(screenId, onBeforePreview)}
          aria-label={t('designerHeader.preview')}
        >
          <Eye size={15} aria-hidden="true" />
          <span className="max-xl:hidden">{t('designerHeader.preview')}</span>
        </Button>
      </SimpleTooltip>
      {onPublish && canPublish && (
        <SimpleTooltip content={publishDisabled ? t('designerHeader.publishAfterSave') : t('designerHeader.publish')}>
          {/* The span keeps the tooltip working while the button is disabled. */}
          <span className="inline-flex">
            <Button
              type="button"
              size="sm"
              className="h-9 gap-2 px-3"
              disabled={publishPending || publishDisabled}
              onClick={() => onPublish()}
              aria-label={t('designerHeader.publish')}
            >
              {publishPending ? <Spinner className="size-3.5" /> : <Upload size={15} aria-hidden="true" />}
              <span className="max-xl:hidden">{t('designerHeader.publish')}</span>
            </Button>
          </span>
        </SimpleTooltip>
      )}
    </div>
  )
}
