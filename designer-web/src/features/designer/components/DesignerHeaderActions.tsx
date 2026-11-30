import { useTranslation } from 'react-i18next'
import { Eye, Play, Rocket, Sparkles } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Spinner } from '@/common/components/ui/spinner'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { openScreenPreview } from '../utils/screen-preview.utils'

export interface DesignerHeaderActionsProps {
  screenId?: string
  canPublish?: boolean
  publishPending?: boolean
  publishDisabled?: boolean
  onPublish?: () => void
  /** Saves pending edits before the preview opens. */
  onBeforePreview?: () => Promise<unknown> | void
  simulatorEnabled?: boolean
  simulatorStatus?: 'idle' | 'loading' | 'connected' | 'error'
  onToggleSimulator?: () => void
  onOpenAssistant?: () => void
}

/** Session actions on the header's right: simulator, preview, publish and the AI assistant. Hidden on phones. */
export function DesignerHeaderActions({
  screenId,
  canPublish = false,
  publishPending = false,
  publishDisabled = false,
  onPublish,
  onBeforePreview,
  simulatorEnabled = false,
  simulatorStatus = 'idle',
  onToggleSimulator,
  onOpenAssistant,
}: DesignerHeaderActionsProps) {
  const { t } = useTranslation()
  const simulatorLabel = simulatorEnabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')

  return (
    <div className="flex items-center gap-2 max-md:hidden">
      {onToggleSimulator && (
        <SimpleTooltip content={simulatorLabel}>
          <Toggle
            variant="outline"
            pressed={simulatorEnabled}
            onPressedChange={() => onToggleSimulator()}
            aria-label={simulatorLabel}
            className={cn(
              'relative size-9 p-0 shadow-none',
              simulatorEnabled
                ? 'border-success bg-success text-success-foreground hover:bg-success/90 data-[state=on]:border-success data-[state=on]:bg-success data-[state=on]:text-success-foreground'
                : 'border-border bg-card text-success hover:bg-accent',
            )}
          >
            <Play
              size={15}
              fill="currentColor"
              aria-hidden="true"
              className={cn(simulatorEnabled && simulatorStatus === 'loading' && 'animate-pulse')}
            />
            {simulatorStatus === 'error' && (
              <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-destructive ring-2 ring-card" />
            )}
          </Toggle>
        </SimpleTooltip>
      )}
      <Button
        type="button"
        variant="outline"
        className="h-9 gap-2 px-3.5 shadow-none"
        disabled={!screenId}
        onClick={() => screenId && openScreenPreview(screenId, onBeforePreview)}
      >
        <Eye size={16} aria-hidden="true" />
        <span className="max-xl:hidden">{t('designerHeader.preview')}</span>
        <span className="sr-only xl:hidden">{t('designerHeader.preview')}</span>
      </Button>
      {onPublish && canPublish && (
        <SimpleTooltip content={publishDisabled ? t('designerHeader.publishAfterSave') : t('designerHeader.publish')}>
          {/* The span keeps the tooltip working while the button is disabled. */}
          <span className="inline-flex">
            <Button
              type="button"
              className="h-9 gap-2 px-4"
              disabled={publishPending || publishDisabled}
              onClick={() => onPublish()}
              aria-label={t('designerHeader.publish')}
            >
              {publishPending ? <Spinner className="size-4" /> : <Rocket size={16} aria-hidden="true" />}
              <span className="max-lg:hidden">{t('designerHeader.publish')}</span>
            </Button>
          </span>
        </SimpleTooltip>
      )}
      {onOpenAssistant && (
        <SimpleTooltip content={t('designerHeader.aiAssistant')}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-9 text-foreground/80 hover:text-primary"
            onClick={onOpenAssistant}
            aria-label={t('designerHeader.aiAssistant')}
          >
            <Sparkles size={18} aria-hidden="true" />
          </Button>
        </SimpleTooltip>
      )}
    </div>
  )
}
