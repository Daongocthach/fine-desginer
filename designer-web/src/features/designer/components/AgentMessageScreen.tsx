import { useTranslation } from 'react-i18next'
import { FileText } from 'lucide-react'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import { cn } from '@/utils/cn'

/** Screen a message was sent from, shown when it is not the screen open now. */
export function AgentMessageScreen({
  screenId,
  screenName,
  currentScreenId,
  inverted = false,
}: {
  screenId?: string | null
  screenName?: string | null
  currentScreenId: string
  /** On a primary-coloured (user) bubble. */
  inverted?: boolean
}) {
  const { t } = useTranslation()
  if (!screenId || screenId === currentScreenId) return null
  const name = screenName ?? t('designer.agent.screens.deleted')
  return (
    <SimpleTooltip content={t('designer.agent.screens.sentFrom', { name })}>
      <span
        className={cn(
          'mb-1 inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 text-3xs font-medium',
          inverted ? 'bg-primary-foreground/15 text-primary-foreground' : 'bg-background text-muted-foreground',
        )}
      >
        <FileText size={10} aria-hidden="true" className="shrink-0" />
        <span className="truncate">{name}</span>
      </span>
    </SimpleTooltip>
  )
}
