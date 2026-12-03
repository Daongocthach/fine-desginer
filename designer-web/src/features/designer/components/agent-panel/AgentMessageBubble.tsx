import { CheckCircle2, Clock3, Copy, ImagePlus, Sparkles, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { AgentStoredMessage } from '@/features/designer/types'
import { copyText } from '@/features/settings/utils/clipboard'
import { cn } from '@/utils/cn'
import { isAgentOutline } from '../../utils/agent-outline.utils'
import { AgentMessageScreen } from '../AgentMessageScreen'
import { AgentMessageWidgets } from '../AgentMessageWidgets'
import { AgentOutlineActions } from '../AgentOutlineActions'
import type { AgentImagePreview } from '../AgentImagePreviewDialog'
import type { ChatMessage, OpenProposal } from './agent-panel.types'

interface AgentMessageBubbleProps {
  message: ChatMessage
  screenId: string
  activeId: string | null
  isLast: boolean
  canEdit: boolean
  now: number
  /** Plans already queued or running in this conversation. */
  plansInUse: Set<string>
  sentImages?: AgentImagePreview[]
  onZoomImage: (image: AgentImagePreview) => void
  onRemoveQueued: (messageId: string) => void
  onBuildOutline: () => void
  onAdjustOutline: () => void
  onAdjustPlan: () => void
  onStartDesign: (message: AgentStoredMessage) => void
  onOpenProposal: (proposal: OpenProposal) => void
}

export function AgentMessageBubble({
  message,
  screenId,
  activeId,
  isLast,
  canEdit,
  now,
  plansInUse,
  sentImages,
  onZoomImage,
  onRemoveQueued,
  onBuildOutline,
  onAdjustOutline,
  onAdjustPlan,
  onStartDesign,
  onOpenProposal,
}: AgentMessageBubbleProps) {
  const { t } = useTranslation()
  const stored = message.stored
  const planOpen = !!stored?.readyToDesign && !!stored.planId && !stored.planUsedAt && !plansInUse.has(stored.planId)
  const planExpired = planOpen && !!stored?.planExpiresAt && new Date(stored.planExpiresAt).getTime() <= now
  return (
    <div key={message.id} className={cn('flex gap-2', message.role === 'user' && 'justify-end')}>
      {message.role === 'assistant' && (
        <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <Sparkles size={12} aria-hidden="true" />
        </div>
      )}
      <div
        className={cn(
          'max-w-[90%] rounded-md px-2.5 py-2 text-2xs leading-5',
          message.role === 'user'
            ? 'bg-primary text-primary-foreground'
            : 'border border-border bg-muted text-foreground/80',
          message.status === 'cancelled' && 'opacity-55',
          message.status === 'failed' && 'ring-1 ring-destructive',
        )}
      >
        <AgentMessageScreen
          screenId={stored?.role === 'USER' ? stored.screenId : undefined}
          screenName={stored?.screenName}
          currentScreenId={screenId}
          inverted
        />
        {message.content && (
          <div className="group/message relative">
            <p className="select-text whitespace-pre-wrap">{message.content}</p>
            <SimpleTooltip content={t('designer.agent.copyMessage')}>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className={cn(
                  'absolute -top-1.5 -right-2 h-5 w-5 opacity-0 transition-opacity group-hover/message:opacity-100 focus-visible:opacity-100',
                  message.role === 'user'
                    ? 'text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground'
                    : 'bg-muted text-muted-foreground',
                )}
                onClick={async () => {
                  if (await copyText(message.content)) toast.success(t('designer.agent.messageCopied'))
                  else toast.error(t('designer.agent.messageCopyFailed'))
                }}
                aria-label={t('designer.agent.copyMessage')}
              >
                <Copy size={11} />
              </Button>
            </SimpleTooltip>
          </div>
        )}
        {sentImages ? (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {sentImages.map((image) => (
              <SimpleTooltip key={image.src} content={t('designer.agent.viewImage', { name: image.name })}>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-14 w-14 overflow-hidden border border-primary-foreground/30 p-0 hover:opacity-90"
                  onClick={() => onZoomImage(image)}
                  aria-label={t('designer.agent.viewImage', { name: image.name })}
                >
                  <img src={image.src} alt="" className="h-full w-full object-cover" />
                </Button>
              </SimpleTooltip>
            ))}
          </div>
        ) : null}
        {!sentImages &&
          message.imageNames.map((name) => (
            <p key={name} className="mt-1 flex items-center gap-1 text-3xs opacity-80">
              <ImagePlus size={11} aria-hidden="true" /> {name}
            </p>
          ))}
        {message.selection.length > 0 && <AgentMessageWidgets widgetIds={message.selection} />}
        {message.status && (
          <div className="mt-1.5 flex items-center justify-end gap-1 text-3xs opacity-80">
            {message.status === 'queued' && <Clock3 size={10} aria-hidden="true" />}
            <SimpleTooltip content={message.error}>
              <span>{t(`designer.agent.messageStatus.${message.status}`)}</span>
            </SimpleTooltip>
            {message.status === 'queued' && activeId && (
              <SimpleTooltip content={t('designer.agent.removeFromQueue')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="h-5 w-5 text-current hover:bg-primary-foreground/15 hover:text-current"
                  onClick={() => onRemoveQueued(message.id)}
                  aria-label={t('designer.agent.removeQueuedMessage')}
                >
                  <X size={10} />
                </Button>
              </SimpleTooltip>
            )}
          </div>
        )}
        {message.status === 'failed' && message.error && <p className="mt-1 text-3xs opacity-90">{message.error}</p>}
        {message.role === 'assistant' && isLast && canEdit && isAgentOutline(message.content) && (
          <AgentOutlineActions disabled={!activeId} onBuild={onBuildOutline} onAdjust={onAdjustOutline} />
        )}
        {planOpen && canEdit && !planExpired && (
          <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border pt-2">
            <Button size="sm" className="h-7 text-3xs" onClick={() => stored && onStartDesign(stored)}>
              <Sparkles size={12} /> {t('designer.agent.startDesign')}
            </Button>
            <Button variant="outline" size="sm" className="h-7 text-3xs" onClick={onAdjustPlan}>
              {t('designer.agent.adjustPlan')}
            </Button>
          </div>
        )}
        {planExpired && (
          <p className="mt-2 border-t border-border pt-2 text-3xs text-muted-foreground">
            {t('designer.agent.planExpired')}
          </p>
        )}
        {stored?.proposal && activeId && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-3xs"
              onClick={() =>
                onOpenProposal({
                  proposal: stored.proposal!,
                  conversationId: activeId,
                  messageId: stored.id,
                  applied: stored.proposalState === 'APPLIED',
                  targetScreen:
                    stored.screenId && stored.screenId !== screenId
                      ? { id: stored.screenId, name: stored.screenName ?? '' }
                      : undefined,
                })
              }
            >
              {t('designer.agent.viewProposal')}
            </Button>
            {stored.proposalState === 'APPLIED' && (
              <span className="inline-flex items-center gap-1 text-3xs text-success">
                <CheckCircle2 size={11} aria-hidden="true" /> {t('designer.agent.proposal.applied')}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
