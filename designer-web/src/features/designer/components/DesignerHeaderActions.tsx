import { useTranslation } from 'react-i18next'
import { Eye, Play } from 'lucide-react'
import { Button } from '@/common/components/ui/button'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'
import { openScreenPreview } from '../utils/screen-preview.utils'

export interface DesignerHeaderActionsProps {
  screenId?: string
  /** Saves pending edits before the preview opens. */
  onBeforePreview?: () => Promise<unknown> | void
  simulatorEnabled?: boolean
  simulatorStatus?: 'idle' | 'loading' | 'connected' | 'error'
  onToggleSimulator?: () => void
}

/** Session actions on the header's right: simulator and preview. Hidden on phones. */
export function DesignerHeaderActions({
  screenId,
  onBeforePreview,
  simulatorEnabled = false,
  simulatorStatus = 'idle',
  onToggleSimulator,
}: DesignerHeaderActionsProps) {
  const { t } = useTranslation()

  return (
    <div className="flex items-center gap-2 max-md:hidden">
      {onToggleSimulator && (
        <SimulatorToggle enabled={simulatorEnabled} status={simulatorStatus} onToggle={onToggleSimulator} />
      )}
      <SimpleTooltip content={t('designerHeader.preview')}>
        <Button
          type="button"
          variant="default"
          aria-label={t('designerHeader.preview')}
          className="h-9 gap-2 px-3.5 shadow-none @max-7xl/header:w-9 @max-7xl/header:px-0"
          disabled={!screenId}
          onClick={() => screenId && openScreenPreview(screenId, onBeforePreview)}
        >
          <Eye size={16} aria-hidden="true" />
          <span className="@max-7xl/header:hidden">{t('designerHeader.preview')}</span>
        </Button>
      </SimpleTooltip>
    </div>
  )
}

export interface SimulatorToggleProps {
  enabled: boolean
  status?: 'idle' | 'loading' | 'connected' | 'error'
  onToggle: () => void
}

/** Turns the designer simulator (live tag values on the canvas and in the 3D editor) on and off. */
export function SimulatorToggle({ enabled, status = 'idle', onToggle }: SimulatorToggleProps) {
  const { t } = useTranslation()
  const label = enabled ? t('designerHeader.simulatorOff') : t('designerHeader.simulatorOn')
  return (
    <SimpleTooltip content={label}>
      <Toggle
        variant="outline"
        pressed={enabled}
        onPressedChange={() => onToggle()}
        aria-label={label}
        className={cn(
          'relative h-9 gap-2 px-3.5 shadow-none',
          enabled
            ? 'border-success bg-success text-success-foreground hover:bg-success/90 hover:text-success-foreground data-[state=on]:border-success data-[state=on]:bg-success data-[state=on]:text-success-foreground'
            : 'border-border bg-card text-foreground hover:bg-accent',
        )}
      >
        <Play size={15} aria-hidden="true" className={cn(enabled && status === 'loading' && 'animate-pulse')} />
        <span>{t('designerHeader.simulator')}</span>
        {status === 'error' && (
          <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-destructive ring-2 ring-card" />
        )}
      </Toggle>
    </SimpleTooltip>
  )
}
