import { isModelAvailable } from '../utils/agent-model.utils'
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { ImagePlus } from 'lucide-react'
import { toast } from '@/common/components/ui/sonner'
import {
  useAgentConversations,
  useAgentMessages,
  useAgentProgress,
  useAgentSettings,
  useAgentUsage,
  useCreateAgentConversation,
  useCancelAgentChat,
  useDeleteAgentConversation,
} from '@/features/designer/hooks/useDesignerAgent'
import {
  conversationRun,
  isRunBusy,
  useAgentConversationRuns,
  type AgentTask,
} from '@/features/designer/hooks/useAgentConversationRuns'
import { saveAgentPreferences, useAgentPreferences } from '@/features/designer/hooks/useAgentPreferences'
import { useShallow } from 'zustand/react/shallow'
import { useDesignerActions, useDesignerStore, useDesignerStoreApi } from '../stores/designer.store'
import { useProject } from '@/features/projects/hooks'
import { getErrorMessage } from '@/services/api'
import { agentDraft, agentImage, agentSkills } from '../utils/agent-document.utils'
import { quotaForModel, weeklyQuotaForModel } from '../utils/agent-usage.utils'
import { designerAgentKeys } from '../designer.keys'
import type { AgentStoredMessage } from '@/features/designer/types'
import type { SavedScreenDesign } from '@/features/screens/types'
import { AgentSettingsDialog } from './AgentSettingsDialog'
import { AgentProposalDialog } from './AgentProposalDialog'
import { AgentConversationList } from './AgentConversationList'
import { AgentImagePreviewDialog, type AgentImagePreview } from './AgentImagePreviewDialog'
import { AgentComposer } from './agent-panel/AgentComposer'
import { AgentMessageList } from './agent-panel/AgentMessageList'
import { AgentPanelHeader } from './agent-panel/AgentPanelHeader'
import { AgentRunStatus } from './agent-panel/AgentRunStatus'
import { localMessage, storedMessage, UUID_PATTERN } from './agent-panel/agent-panel.types'
import { useAgentAttachments } from './agent-panel/useAgentAttachments'
import { useAgentProposalApply } from './agent-panel/useAgentProposalApply'
import { useRememberedConversation } from '../hooks/useRememberedConversation'
import { randomUuid } from '@/utils/uuid.utils'

export interface DesignerAgentPanelProps {
  screenId: string
  screenName?: string
  widgetCount?: number
  onApplied: (saved: SavedScreenDesign) => void
}

export function DesignerAgentPanel({ screenId, screenName, onApplied }: DesignerAgentPanelProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const state = useDesignerStore(
    useShallow((s) => ({ screen: s.screen, documentReady: s.saveState === 'idle' || s.saveState === 'saved' })),
  )
  const selectedWidgets = useDesignerStore(
    useShallow((s) => s.selectedIds.flatMap((id) => s.widgets.find((widget) => widget.id === id) ?? [])),
  )
  const actions = useDesignerActions()
  const store = useDesignerStoreApi()
  // Conversations belong to the project: the same chat follows the user across its screens.
  const projectId = state.screen?.projectId ?? ''
  const settingsQuery = useAgentSettings(screenId)
  const createConversation = useCreateAgentConversation(screenId, projectId)
  const deleteConversation = useDeleteAgentConversation(screenId, projectId)
  const recoveredCancel = useCancelAgentChat(screenId)
  const project = useProject(state.screen?.projectId)
  const canEdit = !!project.data && project.data.accessPermission !== 'VIEW'
  const conversationsQuery = useAgentConversations(screenId, projectId, canEdit)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [panelError, setPanelError] = useState('')
  /** Undefined until the user picks one: the most recent conversation is shown. Null is a new chat. */
  const [selectedId, setSelectedId] = useRememberedConversation(projectId)
  const [view, setView] = useState<'chat' | 'list'>('chat')
  const [now, setNow] = useState(() => Date.now())
  const preferences = useAgentPreferences()
  // Saved once for every screen; screens saved before that keep their own choice as a fallback.
  const skills = agentSkills(
    preferences?.skills ?? state.screen?.config?.agentSkills,
    settingsQuery.data?.defaultSkills ?? [],
  )
  const legacyModel = typeof state.screen?.config?.agentModel === 'string' ? state.screen.config.agentModel : ''
  const savedModel = preferences ? preferences.model : legacyModel
  const outlineFirst = preferences?.outlineFirst !== false
  // A saved model the gateway no longer offers would fail every request: fall back to automatic.
  const model = isModelAvailable(savedModel, settingsQuery.data?.models) ? savedModel : ''
  const usageQuery = useAgentUsage(screenId, Boolean(settingsQuery.data?.connected))
  /** The model requests use: the chosen one, or the server default when automatic. */
  const activeModel = model || settingsQuery.data?.defaultModel || ''
  const activeQuota = quotaForModel(usageQuery.data, activeModel)
  const weeklyQuota = weeklyQuotaForModel(usageQuery.data, activeModel)
  const documentReady = state.documentReady
  const { openProposal, setOpenProposal, applyProposal, autoApply, isApplying } = useAgentProposalApply({
    screenId,
    hasScreen: Boolean(state.screen),
    canEdit,
    documentReady,
    onApplied,
    onError: setPanelError,
  })
  const [prompt, setPrompt] = useState('')
  const { attachments, handlePaste, handleFileChange, removeAttachment, clearAttachments, addFiles } =
    useAgentAttachments({ disabled: isApplying, onError: setPanelError })
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  /** Previews of images sent in this session by message id (image data is not stored on the server). */
  const [sentImages, setSentImages] = useState<Record<string, AgentImagePreview[]>>({})
  const [zoomedImage, setZoomedImage] = useState<AgentImagePreview>()
  /** Images of a discussion, reused when its plan is designed in this session (images are not stored). */
  const planFilesRef = useRef(new Map<string, File[]>())

  const conversations = conversationsQuery.data ?? []
  const activeId = selectedId === undefined ? (conversations[0]?.id ?? null) : selectedId
  const activeIdRef = useRef(activeId)
  const viewRef = useRef(view)
  const activeConversation = conversations.find((conversation) => conversation.id === activeId)

  const refreshConversation = async (conversationId: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: designerAgentKeys.messages(projectId, conversationId) }),
      queryClient.invalidateQueries({ queryKey: designerAgentKeys.conversations(projectId), exact: true }),
    ])
  }

  const runner = useAgentConversationRuns({
    screenId,
    projectId,
    ready: Boolean(state.screen) && canEdit && documentReady && !isApplying,
    fallbackError: t('designer.agent.errors.sendFailed'),
    buildInput: async (task, signal) => {
      // Capture the document when submitting; the server owns queued requests.
      const current = store.getState()
      const images = await Promise.all(task.files.map((file) => agentImage(file)))
      signal.throwIfAborted()
      return {
        conversationId: task.conversationId,
        requestId: task.id,
        mode: task.mode,
        approvedPlanId: task.approvedPlanId,
        prompt: task.content,
        model: model || undefined,
        outlineFirst,
        revision: current.documentRevision,
        baseVersion: current.serverVersion,
        draft: current.screen ? agentDraft(current.screen, current.widgets) : { widgets: [] },
        skills,
        images,
        imageNames: task.imageNames,
        // Unsaved widgets have no server id yet; the server ignores unknown ids.
        selection: (task.selection ?? current.selectedIds).filter((id) => UUID_PATTERN.test(id)).slice(0, 1000),
      }
    },
    onResult: async (task, result) => {
      if (result.kind === 'message' && result.planId && task.files.length > 0)
        planFilesRef.current.set(result.planId, task.files)
      const visible = activeIdRef.current === task.conversationId && viewRef.current === 'chat'
      // A proposal for a screen the user has left waits in the chat for review.
      if (result.kind === 'proposal' && task.screenId !== screenId) {
        toast.info(t('designer.agent.screens.proposalReady'))
        if (!visible) runner.markUnread(task.conversationId)
        return
      }
      // Proposals go straight onto the canvas; the change stays undoable.
      if (result.kind === 'proposal' && (await autoApply(task.conversationId, result))) {
        if (!visible) runner.markUnread(task.conversationId)
        return
      }
      if (!visible) runner.markUnread(task.conversationId)
      else if (result.kind === 'proposal')
        setOpenProposal({
          proposal: result,
          conversationId: task.conversationId,
          messageId: result.messageId,
          applied: false,
        })
    },
    onSettled: (task) => refreshConversation(task.conversationId),
  })

  const run = conversationRun(runner.runs, activeId)
  const activeTask = run.active
  // Recover server-owned work after reload or opening a new browser tab.
  const messagesQuery = useAgentMessages(screenId, projectId, activeId, true)
  const storedMessages = messagesQuery.data
  const recoveredTask = storedMessages?.find((message) => message.status === 'RUNNING')
  const requestId = activeTask?.id ?? recoveredTask?.id
  const recoveredQueue = storedMessages?.filter((message) => message.status === 'QUEUED') ?? []
  const queuedCount = Math.max(run.queue.length, recoveredQueue.length)
  const progressQuery = useAgentProgress(screenId, requestId)
  const lastStep = requestId ? progressQuery.data?.steps.at(-1) : undefined
  const runEntries = Object.entries(runner.runs)
  const busyIds = new Set([
    ...runEntries.filter(([, item]) => isRunBusy(item)).map(([id]) => id),
    ...conversations.filter((conversation) => conversation.running).map((conversation) => conversation.id),
  ])
  const unreadIds = new Set(runEntries.filter(([, item]) => item.unread).map(([id]) => id))
  const otherBusyCount = [...busyIds].filter((id) => id !== activeId).length
  const cancelling = run.cancelling || recoveredCancel.isPending
  const stopRequest = () => {
    if (activeTask && activeId) runner.cancel(activeId)
    else if (requestId)
      recoveredCancel.mutate(
        { requestId },
        {
          onSuccess: () => {
            if (activeId) void refreshConversation(activeId)
          },
        },
      )
  }

  const messages = (storedMessages ?? []).map(storedMessage)
  const knownIds = new Set(messages.map((message) => message.id))
  if (activeTask && !knownIds.has(activeTask.id)) messages.push(localMessage(activeTask, 'running'))
  for (const task of run.failed) if (!knownIds.has(task.id)) messages.push(localMessage(task, 'failed'))
  for (const task of run.queue) if (!knownIds.has(task.id)) messages.push(localMessage(task, 'queued'))
  /** Plans already queued or running in this conversation. */
  const plansInUse = new Set(
    [activeTask, ...run.queue].flatMap((task) => (task?.approvedPlanId ? [task.approvedPlanId] : [])),
  )

  const { markRead } = runner
  useEffect(() => {
    activeIdRef.current = activeId
    viewRef.current = view
    if (activeId && view === 'chat') markRead(activeId)
  }, [activeId, markRead, view])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length, activeId, activeTask])

  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`
  }, [prompt])

  const selectConversation = (conversationId: string | null) => {
    setSelectedId(conversationId)
    setView('chat')
    setPanelError('')
  }

  const newTask = (
    conversationId: string,
    mode: AgentTask['mode'],
    content: string,
    files: File[],
    approvedPlanId?: string,
  ): AgentTask => ({
    id: randomUuid(),
    conversationId,
    screenId,
    mode,
    approvedPlanId,
    content,
    files,
    imageNames: files.map((file) => file.name),
  })

  const submitComposer = async (interrupt = false) => {
    const content = prompt.trim()
    if ((!content && attachments.length === 0) || !state.screen || !canEdit || !documentReady || isApplying) return
    if (createConversation.isPending) return
    setPanelError('')
    let conversationId = activeId
    if (!conversationId) {
      try {
        conversationId = (await createConversation.mutateAsync()).id
        setSelectedId(conversationId)
      } catch (error) {
        setPanelError(getErrorMessage(error, t('designer.agent.conversations.createFailed')))
        return
      }
    }
    const files = attachments.map((attachment) => attachment.file)
    const task = {
      ...newTask(conversationId, 'auto', content || t('designer.agent.imageOnlyPrompt'), files),
      // The badges shown when sending are what the message is about, even if it waits in the queue.
      selection: store.getState().selectedIds,
    }
    runner.enqueue(task, interrupt)
    // The previews stay for this message; their URLs are released when the panel unmounts.
    if (attachments.length > 0)
      setSentImages((current) => ({
        ...current,
        [task.id]: attachments.map((attachment) => ({ src: attachment.previewUrl, name: attachment.file.name })),
      }))
    clearAttachments()
    setPrompt('')
    if (interrupt) stopRequest()
  }

  const startDesign = (message: AgentStoredMessage) => {
    if (!activeId || !message.planId) return
    runner.enqueue(
      newTask(
        activeId,
        'design',
        t('designer.agent.startDesignPrompt', { prompt: message.designPrompt ?? '' }),
        planFilesRef.current.get(message.planId) ?? [],
        message.planId,
      ),
    )
  }

  const removeConversation = async (conversationId: string) => {
    try {
      runner.drop(conversationId)
      await deleteConversation.mutateAsync(conversationId)
      if (conversationId === activeId) setSelectedId(null)
    } catch (error) {
      setPanelError(getErrorMessage(error, t('designer.agent.conversations.deleteFailed')))
    }
  }

  const deselectWidget = (widgetId: string) =>
    actions.select(store.getState().selectedIds.filter((id) => id !== widgetId))

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void submitComposer(false)
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    addFiles(event.dataTransfer.files)
  }

  const composerReady =
    canEdit &&
    documentReady &&
    !isApplying &&
    !createConversation.isPending &&
    !!settingsQuery.data?.connected &&
    (!!prompt.trim() || attachments.length > 0)
  const error = panelError || run.error || settingsQuery.error?.message
  const conversationTitle = activeId
    ? activeConversation?.title || t('designer.agent.conversations.untitled')
    : t('designer.agent.conversations.newChat')

  return (
    <section
      className="relative flex h-full min-h-0 flex-col bg-card text-foreground"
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
      {canEdit && (
        <AgentPanelHeader
          view={view}
          hasUnread={unreadIds.size > 0}
          title={conversationTitle}
          otherBusyCount={otherBusyCount}
          onViewChange={setView}
          onNewChat={() => selectConversation(null)}
        />
      )}

      {view === 'list' ? (
        <AgentConversationList
          conversations={conversations}
          loading={conversationsQuery.isLoading}
          error={
            conversationsQuery.error
              ? getErrorMessage(conversationsQuery.error, t('designer.agent.conversations.loadError'))
              : undefined
          }
          selectedId={activeId}
          busyIds={busyIds}
          unreadIds={unreadIds}
          now={now}
          canEdit={canEdit}
          deleting={deleteConversation.isPending}
          onSelect={selectConversation}
          onDelete={removeConversation}
        />
      ) : (
        <AgentMessageList
          scrollRef={scrollRef}
          screenId={screenId}
          activeId={activeId}
          loading={messagesQuery.isLoading}
          error={
            messagesQuery.error
              ? getErrorMessage(messagesQuery.error, t('designer.agent.conversations.loadError'))
              : undefined
          }
          messages={messages}
          canEdit={canEdit}
          now={now}
          plansInUse={plansInUse}
          sentImages={sentImages}
          onSuggestion={setPrompt}
          onZoomImage={setZoomedImage}
          onRemoveQueued={(messageId) => activeId && runner.removeQueued(activeId, messageId)}
          onBuildOutline={() =>
            activeId && runner.enqueue(newTask(activeId, 'auto', t('designer.agent.outline.buildPrompt'), []))
          }
          onAdjustOutline={() => {
            setPrompt(t('designer.agent.outline.adjustPrefix'))
            textareaRef.current?.focus()
          }}
          onAdjustPlan={() => {
            setPrompt(t('designer.agent.adjustPlanPrefix'))
            textareaRef.current?.focus()
          }}
          onStartDesign={startDesign}
          onOpenProposal={setOpenProposal}
        />
      )}

      {view === 'chat' && (requestId || queuedCount > 0) && activeId && (
        <AgentRunStatus
          requestId={requestId}
          queuedCount={queuedCount}
          cancelling={cancelling}
          recovered={!!recoveredTask}
          responding={run.phase === 'responding'}
          lastStep={lastStep}
          onStop={stopRequest}
        />
      )}
      {error && (
        <p role="alert" className="px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <AgentComposer
        attachments={attachments}
        selectedWidgets={selectedWidgets}
        textareaRef={textareaRef}
        fileInputRef={fileInputRef}
        prompt={prompt}
        canEdit={canEdit}
        isApplying={isApplying}
        requestId={requestId}
        screenName={screenName}
        model={model}
        activeModel={activeModel}
        activeQuota={activeQuota}
        weeklyQuota={weeklyQuota}
        settingsReady={!!settingsQuery.data}
        cancelling={cancelling}
        composerReady={composerReady}
        onPromptChange={setPrompt}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onFileChange={handleFileChange}
        onRemoveAttachment={removeAttachment}
        onZoomImage={setZoomedImage}
        onDeselectWidget={deselectWidget}
        onClearSelection={() => actions.clearSelection()}
        onOpenSettings={() => setSettingsOpen(true)}
        onSubmit={(interrupt) => void submitComposer(interrupt)}
      />

      {settingsOpen && settingsQuery.data && (
        <AgentSettingsDialog
          settings={settingsQuery.data}
          initialSkills={skills}
          initialModel={model}
          initialOutlineFirst={outlineFirst}
          canEdit={canEdit}
          refreshing={settingsQuery.isFetching}
          onRefresh={() => void settingsQuery.refetch()}
          usage={usageQuery.data}
          usageRefreshing={usageQuery.isFetching}
          onRefreshUsage={() => void usageQuery.refetch()}
          onClose={() => setSettingsOpen(false)}
          onSave={(nextSkills, nextModel, nextOutlineFirst) =>
            saveAgentPreferences({
              model: nextModel,
              outlineFirst: nextOutlineFirst,
              skills: nextSkills.map((skill) => ({ id: skill.id, enabled: skill.enabled })),
            })
          }
        />
      )}
      {openProposal && state.screen && (
        <AgentProposalDialog
          proposal={openProposal.proposal}
          screen={state.screen}
          targetScreenName={openProposal.targetScreen?.name}
          applying={isApplying}
          applied={openProposal.applied}
          onApply={() => void applyProposal()}
          onClose={() => setOpenProposal(undefined)}
        />
      )}

      <AgentImagePreviewDialog image={zoomedImage} onClose={() => setZoomedImage(undefined)} />

      {dragging && (
        <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-md border-2 border-dashed border-primary bg-card/95 text-primary backdrop-blur-sm">
          <div className="text-center">
            <ImagePlus size={24} className="mx-auto mb-2" />
            <p className="text-xs font-semibold">{t('designer.agent.dropImagesHint')}</p>
          </div>
        </div>
      )}
    </section>
  )
}
