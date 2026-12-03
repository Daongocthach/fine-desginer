import type { ChangeEvent, ClipboardEvent, KeyboardEvent, RefObject } from 'react'
import { ArrowUp, Paperclip, Settings, X, Zap } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { Textarea } from '@/common/components/ui/textarea'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import type { AgentQuotaWindow } from '@/features/designer/types'
import type { DesignerWidget } from '@/features/widgets/types'
import { cn } from '@/utils/cn'
import { quotaTone } from '../../utils/agent-usage.utils'
import { widgetDisplayName } from '../../utils/widget-display.utils'
import type { AgentImagePreview } from '../AgentImagePreviewDialog'
import { MAX_ATTACHMENTS, MAX_SELECTION_BADGES, type Attachment } from './agent-panel.types'

interface AgentComposerProps {
  attachments: Attachment[]
  selectedWidgets: DesignerWidget[]
  textareaRef: RefObject<HTMLTextAreaElement | null>
  fileInputRef: RefObject<HTMLInputElement | null>
  prompt: string
  canEdit: boolean
  isApplying: boolean
  requestId?: string
  screenName?: string
  model: string
  activeModel: string
  activeQuota?: AgentQuotaWindow
  weeklyQuota?: AgentQuotaWindow
  settingsReady: boolean
  cancelling: boolean
  composerReady: boolean
  onPromptChange: (value: string) => void
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void
  onPaste: (event: ClipboardEvent<HTMLTextAreaElement>) => void
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void
  onRemoveAttachment: (index: number) => void
  onZoomImage: (image: AgentImagePreview) => void
  onDeselectWidget: (widgetId: string) => void
  onClearSelection: () => void
  onOpenSettings: () => void
  onSubmit: (interrupt: boolean) => void
}

export function AgentComposer({
  attachments,
  selectedWidgets,
  textareaRef,
  fileInputRef,
  prompt,
  canEdit,
  isApplying,
  requestId,
  screenName,
  model,
  activeModel,
  activeQuota,
  weeklyQuota,
  settingsReady,
  cancelling,
  composerReady,
  onPromptChange,
  onKeyDown,
  onPaste,
  onFileChange,
  onRemoveAttachment,
  onZoomImage,
  onDeselectWidget,
  onClearSelection,
  onOpenSettings,
  onSubmit,
}: AgentComposerProps) {
  const { t } = useTranslation()
  return (
    <div className="shrink-0 border-t border-border/80 bg-muted/70 p-2">
      <div className="overflow-hidden rounded-lg border border-input bg-field shadow-xs transition-colors focus-within:border-primary">
        {attachments.length > 0 && (
          <div className="flex gap-2 overflow-x-auto border-b border-border p-2">
            {attachments.map((attachment, index) => (
              <div key={attachment.previewUrl} className="group relative h-12 w-12 shrink-0">
                <SimpleTooltip content={t('designer.agent.viewImage', { name: attachment.file.name })}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-full w-full overflow-hidden border border-border p-0 hover:opacity-90"
                    onClick={() => onZoomImage({ src: attachment.previewUrl, name: attachment.file.name })}
                    aria-label={t('designer.agent.viewImage', { name: attachment.file.name })}
                  >
                    <img src={attachment.previewUrl} alt="" className="h-full w-full object-cover" />
                  </Button>
                </SimpleTooltip>
                <Button
                  type="button"
                  variant="destructive"
                  size="icon-xs"
                  className="absolute -right-1.5 -top-1.5 h-5 w-5 opacity-0 shadow-sm group-hover:opacity-100 focus-visible:opacity-100"
                  onClick={() => onRemoveAttachment(index)}
                  aria-label={t('designer.agent.removeAttachment', { name: attachment.file.name })}
                >
                  <X size={11} />
                </Button>
              </div>
            ))}
          </div>
        )}

        {selectedWidgets.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 border-b border-border px-2 py-1.5">
            <span className="text-3xs text-muted-foreground">{t('designer.agent.selectionLabel')}</span>
            {selectedWidgets.slice(0, MAX_SELECTION_BADGES).map((widget) => {
              const name = widgetDisplayName(t, widget)
              return (
                <SimpleTooltip key={widget.id} content={name}>
                  <span className="inline-flex max-w-[140px] items-center gap-0.5 rounded-md bg-primary/10 py-0.5 pl-1.5 pr-0.5 text-3xs font-medium text-primary">
                    <span className="truncate">{name}</span>
                    <SimpleTooltip content={t('designer.agent.removeSelection', { name })}>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="h-4 w-4 shrink-0 text-current hover:bg-primary/15 hover:text-current"
                        onClick={() => onDeselectWidget(widget.id)}
                        aria-label={t('designer.agent.removeSelection', { name })}
                      >
                        <X size={10} />
                      </Button>
                    </SimpleTooltip>
                  </span>
                </SimpleTooltip>
              )
            })}
            {selectedWidgets.length > MAX_SELECTION_BADGES && (
              <SimpleTooltip
                content={selectedWidgets
                  .slice(MAX_SELECTION_BADGES)
                  .map((widget) => widgetDisplayName(t, widget))
                  .join(', ')}
              >
                <Badge variant="offline">
                  {t('designer.agent.selectionMore', { count: selectedWidgets.length - MAX_SELECTION_BADGES })}
                </Badge>
              </SimpleTooltip>
            )}
            {selectedWidgets.length > 1 && (
              <SimpleTooltip content={t('designer.agent.clearSelection')}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="ml-auto h-5 w-5 text-muted-foreground"
                  onClick={() => onClearSelection()}
                  aria-label={t('designer.agent.clearSelection')}
                >
                  <X size={11} />
                </Button>
              </SimpleTooltip>
            )}
          </div>
        )}

        <Textarea
          ref={textareaRef}
          disabled={!canEdit || isApplying}
          maxLength={8000}
          value={prompt}
          onChange={(event) => onPromptChange(event.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          placeholder={
            requestId
              ? t('designer.agent.queuePlaceholder')
              : screenName
                ? t('designer.agent.screens.placeholder', { name: screenName })
                : t('designer.agent.placeholder')
          }
          aria-label={t('designer.agent.inputLabel')}
          className="min-h-14 max-h-[120px] resize-none rounded-none border-0 bg-transparent px-3 py-2 text-xs shadow-none hover:bg-transparent focus-visible:bg-transparent focus-visible:ring-0"
        />

        <div className="flex items-center gap-1.5 px-2 pb-2">
          <input ref={fileInputRef} type="file" accept="image/*" multiple className="hidden" onChange={onFileChange} />
          <SimpleTooltip content={t('designer.agent.uploadImages')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => fileInputRef.current?.click()}
              disabled={isApplying || !canEdit || attachments.length >= MAX_ATTACHMENTS}
              aria-label={t('designer.agent.uploadImages')}
            >
              <Paperclip size={14} />
            </Button>
          </SimpleTooltip>

          <SimpleTooltip
            content={[
              model
                ? t('designer.agent.modelTitle', { model })
                : activeModel
                  ? t('designer.agent.autoModelActiveTitle', { model: activeModel })
                  : t('designer.agent.autoModelTitle'),
              activeQuota &&
                t('designer.agent.usage.remainingTitle', {
                  label: activeQuota.label,
                  percent: activeQuota.remainingPercent,
                }),
              weeklyQuota &&
                t('designer.agent.usage.remainingTitle', {
                  label: weeklyQuota.label,
                  percent: weeklyQuota.remainingPercent,
                }),
            ]
              .filter(Boolean)
              .join(' · ')}
          >
            <Button
              variant="ghost"
              size="sm"
              className="min-w-0 max-w-48 px-2 text-3xs font-normal text-muted-foreground"
              aria-label={t('designer.agent.openSettings')}
              disabled={isApplying || !settingsReady}
              onClick={() => onOpenSettings()}
            >
              <Settings size={14} className="shrink-0" />
              <span className="truncate">
                {activeModel
                  ? model
                    ? activeModel.split('/').at(-1)
                    : t('designer.agent.autoModelShort', { model: activeModel.split('/').at(-1) })
                  : t('designer.agent.aiSettings')}
              </span>
              {activeQuota && (
                <span className={cn('shrink-0 tabular-nums', quotaTone(activeQuota.remainingPercent))}>
                  {activeQuota.remainingPercent}%
                </span>
              )}
              {weeklyQuota && (
                <span className={cn('shrink-0 tabular-nums', quotaTone(weeklyQuota.remainingPercent))}>
                  {t('designer.agent.usage.weeklyShort', { percent: weeklyQuota.remainingPercent })}
                </span>
              )}
            </Button>
          </SimpleTooltip>

          {requestId && (
            <SimpleTooltip content={t('designer.agent.interruptAndSend')}>
              <Button
                type="button"
                variant="outline"
                size="icon-xs"
                className="ml-auto text-warning hover:text-warning"
                disabled={!composerReady || cancelling}
                onClick={() => onSubmit(true)}
                aria-label={t('designer.agent.interruptAndSend')}
              >
                <Zap size={14} />
              </Button>
            </SimpleTooltip>
          )}
          <SimpleTooltip content={requestId ? t('designer.agent.addToQueue') : t('designer.agent.sendMessage')}>
            <Button
              type="button"
              size="icon-xs"
              className={cn(!requestId && 'ml-auto')}
              disabled={!composerReady}
              onClick={() => onSubmit(false)}
              aria-label={requestId ? t('designer.agent.addRequestToQueue') : t('designer.agent.sendMessage')}
            >
              <ArrowUp size={14} />
            </Button>
          </SimpleTooltip>
        </div>
      </div>
    </div>
  )
}
