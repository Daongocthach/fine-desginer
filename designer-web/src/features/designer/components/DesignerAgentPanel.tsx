import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowUp, Bot, ImagePlus, Paperclip, Settings, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  useAgentChat,
  useAgentSettings,
  useApplyAgentProposal,
  useDesignerAgentContext,
} from '@/features/designer/hooks/use-designer-agent'
import { useDesignerStore } from '../stores/designer.store'
import { useProject } from '@/features/projects/use-projects'
import { agentDraft, agentImage, agentSkills } from '../agent-document'
import { normalizeWidget } from '../designer.types'
import type { AgentProposal } from '@/api/designer-agent.api'
import AgentSettingsDialog from './AgentSettingsDialog'
import AgentProposalDialog from './AgentProposalDialog'
import { cn } from '@/lib/utils'

interface Attachment {
  file: File
  previewUrl: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  imageNames?: string[]
  proposal?: AgentProposal
}

export interface DesignerAgentPanelProps {
  screenId: string
  screenName?: string
  widgetCount?: number
}

export default function DesignerAgentPanel({ screenId, screenName, widgetCount = 0 }: DesignerAgentPanelProps) {
  const { t } = useTranslation()
  const { state, actions } = useDesignerStore()
  const settingsQuery = useAgentSettings(screenId)
  const chat = useAgentChat(screenId)
  const applyProposalMutation = useApplyAgentProposal(screenId)
  const project = useProject(state.screen?.projectId)
  const canEdit = !!project.data && project.data.accessPermission !== 'VIEW'
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [proposal, setProposal] = useState<AgentProposal>()
  const [preparing, setPreparing] = useState(false)
  const [error, setError] = useState('')
  const skills = agentSkills(state.screen?.config?.agentSkills, settingsQuery.data?.defaultSkills ?? [])
  const model = typeof state.screen?.config?.agentModel === 'string' ? state.screen.config.agentModel : ''
  const documentReady = state.saveState === 'idle' || state.saveState === 'saved'
  const busy = preparing || chat.isPending || applyProposalMutation.isPending
  const inFlight = useRef(false)
  function setModel(value: string) {
    if (state.screen)
      actions.setScreen({
        ...state.screen,
        config: { ...state.screen.config, agentModel: value === '__auto' ? '' : value },
      })
  }
  const [prompt, setPrompt] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const attachmentsRef = useRef<Attachment[]>([])
  const contextQuery = useDesignerAgentContext(screenId)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    attachmentsRef.current = attachments
  }, [attachments])

  useEffect(
    () => () => {
      attachmentsRef.current.forEach((attachment) => URL.revokeObjectURL(attachment.previewUrl))
    },
    [],
  )

  const addFiles = (files: FileList | File[]) => {
    if (busy) return
    const images = Array.from(files).filter((file) => file.type.startsWith('image/'))
    if (images.length === 0) return

    setAttachments((current) => [
      ...current,
      ...images.slice(0, 3 - current.length).map((file) => ({ file, previewUrl: URL.createObjectURL(file) })),
    ])
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) addFiles(event.target.files)
    event.target.value = ''
  }

  const removeAttachment = (index: number) => {
    setAttachments((current) => {
      const target = current[index]
      if (target) URL.revokeObjectURL(target.previewUrl)
      return current.filter((_, attachmentIndex) => attachmentIndex !== index)
    })
  }

  const sendMessage = async () => {
    const content = prompt.trim()
    if ((!content && attachments.length === 0) || inFlight.current || !state.screen || !canEdit || !documentReady)
      return
    inFlight.current = true
    setPreparing(true)
    setError('')
    const revision = state.documentRevision
    const imageNames = attachments.map((attachment) => attachment.file.name)
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: content || 'Thiết kế từ ảnh',
      imageNames,
    }
    setMessages((current) => [...current, userMessage])
    try {
      const images = await Promise.all(attachments.map((attachment) => agentImage(attachment.file)))
      const result = await chat.mutateAsync({
        prompt: content || 'Thiết kế giao diện theo ảnh tham chiếu.',
        model: model || undefined,
        revision,
        baseVersion: state.serverVersion,
        draft: agentDraft(state.screen, state.widgets),
        skills,
        images,
        history: messages
          .slice(-12)
          .map((message) => ({ role: message.role, content: message.content.slice(0, 8000) })),
      })
      const assistantMessage: ChatMessage =
        result.kind === 'message'
          ? { id: crypto.randomUUID(), role: 'assistant', content: result.message }
          : {
              id: crypto.randomUUID(),
              role: 'assistant',
              content: result.normalizedProposal.assistantMessage,
              proposal: result,
            }
      setMessages((current) => [...current, assistantMessage])
      if (result.kind === 'proposal') setProposal(result)
      attachments.forEach((attachment) => URL.revokeObjectURL(attachment.previewUrl))
      setAttachments([])
      setPrompt('')
    } catch (error) {
      setMessages((current) => current.filter((message) => message.id !== userMessage.id))
      setError(error instanceof Error ? error.message : 'Không gửi được yêu cầu AI.')
    } finally {
      inFlight.current = false
      setPreparing(false)
    }
  }

  async function applyProposal() {
    if (
      !proposal ||
      !state.screen ||
      proposal.revision !== state.documentRevision ||
      proposal.baseVersion !== state.serverVersion ||
      !canEdit ||
      !documentReady
    )
      return
    setError('')
    actions.setDocumentLocked(true)
    try {
      const saved = await applyProposalMutation.mutateAsync({
        baseVersion: proposal.baseVersion,
        operations: proposal.operations,
      })
      const design = proposal.normalizedProposal.design
      actions.replaceSavedDocument(
        { ...state.screen, ...design.screen, config: state.screen.config, designVersion: saved.designVersion },
        design.widgets.map((widget) =>
          normalizeWidget({
            ...widget,
            screenId,
            bindings: widget.bindings?.map((binding) => ({ ...binding })),
            actions: widget.actions?.map((action) => ({ ...action })),
          }),
        ),
        saved.designVersion,
      )
      setProposal(undefined)
    } catch (requestError) {
      actions.setDocumentLocked(false)
      setError(requestError instanceof Error ? requestError.message : 'Không áp dụng được đề xuất AI.')
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void sendMessage()
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    addFiles(event.dataTransfer.files)
  }

  return (
    <section
      className="relative flex h-full min-h-0 flex-col bg-white text-slate-800 dark:bg-[#080e1a] dark:text-slate-100"
      onDragEnter={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false)
      }}
      onDrop={handleDrop}
    >
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-slate-200/80 px-3 dark:border-slate-800/80">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-600 text-white shadow-xs">
          <Sparkles size={14} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-xs font-semibold">{t('designer.agent.title', 'Trợ lý Thiết kế AI')}</h2>
          <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
            {screenName || t('designer.agent.currentScreen', 'Màn hình hiện tại')} · {widgetCount}{' '}
            {t('designer.sidebar.widgets', 'Tiện ích')}
          </p>
        </div>
        <span
          className={cn(
            'rounded-md border px-1.5 py-0.5 text-[9px] font-medium',
            contextQuery.isSuccess
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-300'
              : contextQuery.isError
                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-300'
                : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-300',
          )}
          title={settingsQuery.data?.message}
        >
          {contextQuery.isSuccess
            ? settingsQuery.data?.connected
              ? '9Router'
              : 'Chưa kết nối AI'
            : contextQuery.isError
              ? t('designer.agent.resourceError', 'Lỗi tài nguyên')
              : t('designer.agent.loading', 'Đang tải…')}
        </span>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-900/70 dark:bg-blue-950/40 dark:text-blue-300">
              <Bot size={20} aria-hidden="true" />
            </div>
            <h3 className="text-sm font-semibold">
              {t('designer.agent.howCanIHelp', 'Tôi có thể hỗ trợ gì cho bạn?')}
            </h3>
            <p className="mt-1 max-w-56 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
              {t(
                'designer.agent.helpDescription',
                'Yêu cầu Trợ lý tạo màn hình, sắp xếp tiện ích hoặc dùng ảnh tham khảo để thiết kế.',
              )}
            </p>
            {contextQuery.data && (
              <p className="mt-1 text-[10px] text-slate-400">
                {t('designer.agent.stats', '{{widgetTypes}} loại tiện ích · {{tags}} biến khả dụng', {
                  widgetTypes: contextQuery.data.widgetDefinitions.length,
                  tags: contextQuery.data.tags.length,
                })}
              </p>
            )}
            <div className="mt-4 grid w-full gap-1.5">
              {[
                t('designer.agent.suggestion1', 'Tạo màn hình giám sát máy bơm'),
                t('designer.agent.suggestion2', 'Tối ưu bố cục giao diện hiện tại'),
                t('designer.agent.suggestion3', 'Thiết kế từ hình ảnh tham chiếu'),
              ].map((suggestion) => (
                <Button
                  key={suggestion}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-auto justify-start whitespace-normal px-2.5 py-2 text-left text-[11px] font-normal"
                  onClick={() => setPrompt(suggestion)}
                >
                  {suggestion}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4" aria-live="polite">
            {messages.map((message) => (
              <div key={message.id} className={cn('flex gap-2', message.role === 'user' && 'justify-end')}>
                {message.role === 'assistant' && (
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white">
                    <Sparkles size={12} />
                  </div>
                )}
                <div
                  className={cn(
                    'max-w-[85%] rounded-md px-2.5 py-2 text-[11px] leading-5',
                    message.role === 'user'
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-200',
                  )}
                >
                  {message.content && <p className="whitespace-pre-wrap">{message.content}</p>}
                  {message.proposal && (
                    <Button variant="outline" size="sm" className="mt-2" onClick={() => setProposal(message.proposal)}>
                      Xem đề xuất
                    </Button>
                  )}
                  {message.imageNames?.map((name) => (
                    <p key={name} className="mt-1 flex items-center gap-1 text-[10px] opacity-80">
                      <ImagePlus size={11} /> {name}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {busy && (
        <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
          AI đang phản hồi…
        </p>
      )}
      {(error || settingsQuery.error) && (
        <p role="alert" className="px-3 py-2 text-xs text-destructive">
          {error || settingsQuery.error?.message}
        </p>
      )}

      <div className="shrink-0 border-t border-slate-200/80 bg-slate-50/70 p-2 dark:border-slate-800/80 dark:bg-[#09101d]">
        <div className="overflow-hidden rounded-md border border-slate-300 bg-white shadow-xs focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/15 dark:border-slate-700 dark:bg-[#0c1629]">
          {attachments.length > 0 && (
            <div className="flex gap-2 overflow-x-auto border-b border-slate-200 p-2 dark:border-slate-800">
              {attachments.map((attachment, index) => (
                <div key={`${attachment.file.name}-${index}`} className="group relative h-12 w-12 shrink-0">
                  <img
                    src={attachment.previewUrl}
                    alt={attachment.file.name}
                    className="h-full w-full rounded-md object-cover"
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="icon-xs"
                    className="absolute -right-1.5 -top-1.5 h-5 w-5 opacity-0 shadow-sm group-hover:opacity-100"
                    onClick={() => removeAttachment(index)}
                    aria-label={`Remove ${attachment.file.name}`}
                  >
                    <X size={11} />
                  </Button>
                </div>
              ))}
            </div>
          )}

          <Textarea
            disabled={busy || !canEdit}
            maxLength={8000}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('designer.agent.placeholder', 'Hỏi Trợ lý thiết kế…')}
            aria-label={t('designer.agent.inputLabel', 'Nhắn tin cho Trợ lý')}
            className="min-h-20 resize-none rounded-none border-0 bg-transparent px-3 py-2 text-xs shadow-none focus-visible:ring-0"
          />

          <div className="flex items-center gap-1.5 px-2 pb-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => fileInputRef.current?.click()}
              disabled={busy || !canEdit || attachments.length >= 3}
              aria-label={t('designer.agent.uploadImages', 'Tải ảnh lên')}
              title={t('designer.agent.uploadImages', 'Tải ảnh lên')}
            >
              <Paperclip size={14} />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              aria-label="Settings Agent"
              title="Settings · Quản lý skill"
              disabled={busy || !settingsQuery.data}
              onClick={() => setSettingsOpen(true)}
            >
              <Settings size={16} />
            </Button>

            <Select value={model || '__auto'} onValueChange={setModel} disabled={busy || !canEdit}>
              <SelectTrigger className="h-7 w-auto min-w-24 border-0 bg-transparent px-2 text-[10px] shadow-none focus:ring-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__auto">Auto</SelectItem>
                {model && !settingsQuery.data?.models.some((item) => item.id === model) && (
                  <SelectItem value={model}>{model}</SelectItem>
                )}
                {(settingsQuery.data?.models ?? []).map((item) => (
                  <SelectItem key={item.id} value={item.id} className="text-xs">
                    {item.id}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              size="icon-xs"
              className="ml-auto"
              disabled={
                busy ||
                !canEdit ||
                !documentReady ||
                !settingsQuery.data?.connected ||
                (!prompt.trim() && attachments.length === 0)
              }
              onClick={() => void sendMessage()}
              aria-label={t('designer.agent.sendMessage', 'Gửi yêu cầu')}
              title={t('designer.agent.sendMessage', 'Gửi yêu cầu')}
            >
              <ArrowUp size={14} />
            </Button>
          </div>
        </div>
        <p className="mt-1.5 text-center text-[9px] text-slate-400">
          {t('designer.agent.shortcutHint', 'Nhấn Enter để gửi · Shift+Enter để xuống dòng')}
        </p>
      </div>

      {settingsOpen && settingsQuery.data && (
        <AgentSettingsDialog
          settings={settingsQuery.data}
          initialSkills={skills}
          initialModel={model}
          canEdit={canEdit}
          refreshing={settingsQuery.isFetching}
          onRefresh={() => void settingsQuery.refetch()}
          onClose={() => setSettingsOpen(false)}
          onSave={(nextSkills, nextModel) => {
            if (state.screen)
              actions.setScreen({
                ...state.screen,
                config: { ...state.screen.config, agentSkills: nextSkills, agentModel: nextModel },
              })
          }}
        />
      )}
      {proposal && state.screen && (
        <AgentProposalDialog
          proposal={proposal}
          screen={state.screen}
          stale={
            proposal.revision !== state.documentRevision ||
            proposal.baseVersion !== state.serverVersion ||
            !documentReady ||
            !canEdit
          }
          applying={applyProposalMutation.isPending}
          onApply={() => void applyProposal()}
          onClose={() => setProposal(undefined)}
        />
      )}

      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-md border-2 border-dashed border-blue-500 bg-blue-50/95 text-blue-700 backdrop-blur-sm dark:bg-blue-950/90 dark:text-blue-200">
          <div className="text-center">
            <ImagePlus size={24} className="mx-auto mb-2" />
            <p className="text-xs font-semibold">{t('designer.agent.dropImagesHint', 'Thả hình ảnh vào đây')}</p>
          </div>
        </div>
      )}
    </section>
  )
}
