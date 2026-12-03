import { Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'

interface AgentRunStatusProps {
  requestId?: string
  queuedCount: number
  cancelling: boolean
  recovered: boolean
  responding: boolean
  lastStep?: { summary: string }
  onStop: () => void
}

export function AgentRunStatus({
  requestId,
  queuedCount,
  cancelling,
  recovered,
  responding,
  lastStep,
  onStop,
}: AgentRunStatusProps) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-2 border-t border-border/70 px-3 py-2 text-3xs text-muted-foreground">
      <span role="status" className="min-w-0 flex-1 truncate">
        {requestId
          ? cancelling
            ? t('designer.agent.progress.stopping')
            : recovered || responding
              ? lastStep
                ? t('designer.agent.progress.step', { step: lastStep.summary })
                : t('designer.agent.progress.responding')
              : t('designer.agent.progress.preparing')
          : t('designer.agent.progress.waiting')}
      </span>
      {queuedCount > 0 && (
        <span className="rounded-md bg-muted px-1.5 py-0.5">
          {t('designer.agent.queueCount', { count: queuedCount })}
        </span>
      )}
      {requestId && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 gap-1 px-2 text-3xs text-destructive hover:text-destructive"
          onClick={onStop}
          disabled={cancelling}
        >
          <Square size={10} fill="currentColor" /> {t('designer.stop')}
        </Button>
      )}
    </div>
  )
}
