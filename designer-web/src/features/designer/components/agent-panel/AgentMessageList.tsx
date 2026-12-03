import { Bot } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import type { AgentStoredMessage } from '@/features/designer/types'
import type { AgentImagePreview } from '../AgentImagePreviewDialog'
import { AgentMessageBubble } from './AgentMessageBubble'
import type { ChatMessage, OpenProposal } from './agent-panel.types'

interface AgentMessageListProps {
  scrollRef: React.Ref<HTMLDivElement>
  screenId: string
  activeId: string | null
  loading: boolean
  error?: string
  messages: ChatMessage[]
  canEdit: boolean
  now: number
  plansInUse: Set<string>
  sentImages: Record<string, AgentImagePreview[]>
  onSuggestion: (suggestion: string) => void
  onZoomImage: (image: AgentImagePreview) => void
  onRemoveQueued: (messageId: string) => void
  onBuildOutline: () => void
  onAdjustOutline: () => void
  onAdjustPlan: () => void
  onStartDesign: (message: AgentStoredMessage) => void
  onOpenProposal: (proposal: OpenProposal) => void
}

export function AgentMessageList({
  scrollRef,
  screenId,
  activeId,
  loading,
  error,
  messages,
  canEdit,
  now,
  plansInUse,
  sentImages,
  onSuggestion,
  onZoomImage,
  onRemoveQueued,
  onBuildOutline,
  onAdjustOutline,
  onAdjustPlan,
  onStartDesign,
  onOpenProposal,
}: AgentMessageListProps) {
  const { t } = useTranslation()
  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
      {activeId && loading ? (
        <p role="status" className="text-center text-xs text-muted-foreground">
          {t('designer.agent.conversations.loadingMessages')}
        </p>
      ) : activeId && error ? (
        <p role="alert" className="text-center text-xs text-destructive">
          {error}
        </p>
      ) : messages.length === 0 ? (
        <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-primary/30 bg-primary/10 text-primary">
            <Bot size={20} aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold">{t('designer.agent.howCanIHelp')}</h3>
          <div className="mt-4 grid w-full gap-1.5">
            {[t('designer.agent.suggestion1'), t('designer.agent.suggestion2'), t('designer.agent.suggestion3')].map(
              (suggestion) => (
                <Button
                  key={suggestion}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto justify-start whitespace-normal px-2.5 py-2 text-left text-2xs font-normal"
                  onClick={() => onSuggestion(suggestion)}
                >
                  {suggestion}
                </Button>
              ),
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4" aria-live="polite">
          {messages.map((message) => (
            <AgentMessageBubble
              key={message.id}
              message={message}
              screenId={screenId}
              activeId={activeId}
              isLast={message.id === messages.at(-1)?.id}
              canEdit={canEdit}
              now={now}
              plansInUse={plansInUse}
              sentImages={sentImages[message.id]}
              onZoomImage={onZoomImage}
              onRemoveQueued={onRemoveQueued}
              onBuildOutline={onBuildOutline}
              onAdjustOutline={onAdjustOutline}
              onAdjustPlan={onAdjustPlan}
              onStartDesign={onStartDesign}
              onOpenProposal={onOpenProposal}
            />
          ))}
        </div>
      )}
    </div>
  )
}
