import { isModelAvailable } from '../utils/agent-model.utils'
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowUp,
  Bot,
  CheckCircle2,
  Clock3,
  Copy,
  History,
  ImagePlus,
  Paperclip,
  Plus,
  Settings,
  Sparkles,
  Square,
  X,
  Zap,
} from 'lucide-react'
import { Badge } from '@/common/components/ui/badge'
import { Button } from '@/common/components/ui/button'
import { toast } from '@/common/components/ui/sonner'
import { Textarea } from '@/common/components/ui/textarea'
import { Toggle } from '@/common/components/ui/toggle'
import { SimpleTooltip } from '@/common/components/ui/tooltip'
import {
  useAgentConversations,
  useAgentMessages,
  useAgentProgress,
  useAgentSettings,
  useAgentUsage,
  useApplyAgentProposal,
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
import { agentDraft, agentImage, agentSkills, clipboardImageFiles } from '../utils/agent-document.utils'
import { quotaForModel, quotaTone, weeklyQuotaForModel } from '../utils/agent-usage.utils'
import { designerAgentKeys } from '../designer.keys'
import type { AgentProposal, AgentProposalResponse, AgentStoredMessage } from '@/features/designer/types'
import type { SavedScreenDesign } from '@/features/screens/types'
import { AgentSettingsDialog } from './AgentSettingsDialog'
import { AgentOutlineActions } from './AgentOutlineActions'
import { isAgentOutline } from '../utils/agent-outline.utils'
import {
  proposalChangeCount,
  proposalNeedsReview,
  waitUntilDocumentClean,
} from '../utils/agent-auto-apply.utils'
import { AgentProposalDialog } from './AgentProposalDialog'
import { AgentConversationList } from './AgentConversationList'
import { AgentImagePreviewDialog, type AgentImagePreview } from './AgentImagePreviewDialog'
import { AgentMessageWidgets } from './AgentMessageWidgets'
import { AgentMessageScreen } from './AgentMessageScreen'
import { useRememberedConversation } from '../hooks/useRememberedConversation'
import { cn } from '@/utils/cn'
import { copyText } from '@/features/settings/utils/clipboard'
import { widgetDisplayName } from '../utils/widget-display.utils'
import { randomUuid } from '@/utils/uuid.utils'

interface Attachment {
  file: File
  previewUrl: string
}

const MAX_ATTACHMENTS = 3
/** Selected widgets shown as badges above the message box; the rest are counted. */
const MAX_SELECTION_BADGES = 4
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type MessageStatus = 'queued' | 'running' | 'cancelled' | 'failed'

/** A message as shown: stored on the server, or still local (queued, or failed before being stored). */
interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  imageNames: string[]
  selection: string[]
  status?: MessageStatus
  error?: string
  stored?: AgentStoredMessage
}

interface OpenProposal {
  proposal: AgentProposal
  conversationId: string
  messageId?: string
  applied: boolean
  /** Screen the proposal was made on, when it is not the open one. */
  targetScreen?: { id: string; name: string }
}

export interface DesignerAgentPanelProps {
  screenId: string
  screenName?: string
  widgetCount?: number
  onApplied: (saved: SavedScreenDesign) => void
}

const STORED_STATUS: Partial<Record<AgentStoredMessage['status'], MessageStatus>> = {
  RUNNING: 'running',
  QUEUED: 'queued',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
}

function storedMessage(message: AgentStoredMessage): ChatMessage {
  return {
    id: message.id,
    role: message.role === 'USER' ? 'user' : 'assistant',
    content: message.content,
    imageNames: message.imageNames,
    selection: message.selection ?? [],
    status: message.role === 'USER' ? STORED_STATUS[message.status] : undefined,
    error: message.error ?? undefined,
    stored: message,
  }
}

function localMessage(task: AgentTask, status: MessageStatus, error?: string): ChatMessage {
  return {
    id: task.id,
    role: 'user',
    content: task.content,
    imageNames: task.imageNames,
    selection: task.selection ?? [],
    status,
    error,
  }
}

export function DesignerAgentPanel({ screenId, screenName, onApplied }: DesignerAgentPanelProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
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
  const applyProposalMutation = useApplyAgentProposal(screenId)
  const createConversation = useCreateAgentConversation(screenId, projectId)
  const deleteConversation = useDeleteAgentConversation(screenId, projectId)
  const recoveredCancel = useCancelAgentChat(screenId)
  const project = useProject(state.screen?.projectId)
  const canEdit = !!project.data && project.data.accessPermission !== 'VIEW'
  const conversationsQuery = useAgentConversations(screenId, projectId, canEdit)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [openProposal, setOpenProposal] = useState<OpenProposal>()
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
  const isApplying = applyProposalMutation.isPending
  const [prompt, setPrompt] = useState('')
  const [attachments, setAttachments] = useState<Attachment[]>([])
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const attachmentsRef = useRef<Attachment[]>([])
  /** Every preview URL created in this panel, released when it unmounts. */
  const objectUrlsRef = useRef(new Set<string>())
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
    attachmentsRef.current = attachments
  }, [attachments])

  useEffect(() => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.style.height = 'auto'
    textarea.style.height = `${Math.min(textarea.scrollHeight, 120)}px`
  }, [prompt])

  useEffect(
    () => () => {
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
    },
    [],
  )

  const selectConversation = (conversationId: string | null) => {
    setSelectedId(conversationId)
    setView('chat')
    setPanelError('')
  }

  const addFiles = (files: FileList | File[]) => {
    if (isApplying) return
    const images = Array.from(files).filter((file) => file.type.startsWith('image/'))
    if (images.length === 0) return
    const room = MAX_ATTACHMENTS - attachmentsRef.current.length
    if (images.length > room) setPanelError(t('designer.agent.imageErrors.tooMany', { count: MAX_ATTACHMENTS }))
    const added = images.slice(0, Math.max(0, room)).map((file) => {
      const previewUrl = URL.createObjectURL(file)
      objectUrlsRef.current.add(previewUrl)
      return { file, previewUrl }
    })
    if (added.length === 0) return
    attachmentsRef.current = [...attachmentsRef.current, ...added]
    setAttachments(attachmentsRef.current)
  }

  /** Images pasted into the message box become attachments; pasted text is kept as usual. */
  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const startIndex = attachmentsRef.current.length
    const pasted = clipboardImageFiles(event.clipboardData, (index) =>
      t('designer.agent.pastedImageName', { index: startIndex + index + 1 }),
    )
    if (pasted.length === 0) return
    event.preventDefault()
    addFiles(pasted)
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) addFiles(event.target.files)
    event.target.value = ''
  }

  const removeAttachment = (index: number) => {
    const target = attachmentsRef.current[index]
    if (target) {
      URL.revokeObjectURL(target.previewUrl)
      objectUrlsRef.current.delete(target.previewUrl)
    }
    attachmentsRef.current = attachmentsRef.current.filter((_, attachmentIndex) => attachmentIndex !== index)
    setAttachments(attachmentsRef.current)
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
    attachmentsRef.current = []
    setAttachments([])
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

  /**
   * Saves a proposal through the backend and loads the result into the canvas.
   * A proposal of another screen is saved there; the user can open it.
   */
  async function saveProposal(proposal: AgentProposal, messageId?: string, targetScreen?: OpenProposal['targetScreen']) {
    setPanelError('')
    actions.setDocumentLocked(true)
    try {
      const saved = await applyProposalMutation.mutateAsync({
        targetScreenId: targetScreen?.id,
        baseVersion: proposal.baseVersion,
        operations: proposal.operations,
        tagOperations: proposal.tagOperations?.length ? proposal.tagOperations : undefined,
        screenOperations: proposal.screenOperations?.length ? proposal.screenOperations : undefined,
        glossaryOperations: proposal.glossaryOperations?.length ? proposal.glossaryOperations : undefined,
        screenDesigns: proposal.screenDesigns?.length
          ? proposal.screenDesigns.map(({ screenId: id, operations }) => ({ screenId: id, operations }))
          : undefined,
        messageId,
      })
      if (targetScreen) {
        // The open screen picks up its own changes (if any) from the collaboration channel.
        actions.setDocumentLocked(false)
        toast.success(t('designer.agent.screens.appliedTo', { name: targetScreen.name }), {
          action: { label: t('designer.agent.screens.open'), onClick: () => navigate(`/designer/${targetScreen.id}`) },
        })
      } else onApplied(saved)
      announceOtherScreens(saved.otherScreens, targetScreen?.id)
      return true
    } catch (requestError) {
      actions.setDocumentLocked(false)
      setPanelError(requestError instanceof Error ? requestError.message : t('designer.agent.errors.applyFailed'))
      return false
    }
  }

  async function applyProposal() {
    if (!openProposal || !state.screen || !canEdit || !documentReady) return
    if (await saveProposal(openProposal.proposal, openProposal.messageId, openProposal.targetScreen))
      setOpenProposal(undefined)
  }

  /** Other screens the proposal changed, with a link to open them. */
  function announceOtherScreens(screens: { id: string; name: string }[] | undefined, skip?: string) {
    const others = (screens ?? []).filter((item) => item.id !== screenId && item.id !== skip)
    if (others.length === 0) return
    toast.info(t('designer.agent.screens.alsoChanged', { names: others.map((item) => item.name).join(', ') }), {
      action: { label: t('designer.agent.screens.open'), onClick: () => navigate(`/designer/${others[0].id}`) },
    })
  }

  /**
   * Applies an AI proposal right away (after pending canvas edits are saved).
   * Returns false when the user should review it instead: it deletes tags,
   * is invalid, or could not be applied.
   */
  async function autoApply(conversationId: string, proposal: AgentProposalResponse) {
    if (!canEdit || !proposal.valid || proposalChangeCount(proposal) === 0) return false
    if (proposalNeedsReview(proposal)) {
      toast.info(t('designer.agent.deleteTagsReview'))
      return false
    }
    // The server merges the proposal into the latest stored design.
    if (!(await waitUntilDocumentClean(store)) || applyProposalMutation.isPending) return false
    if (!(await saveProposal(proposal, proposal.messageId))) return false
    toast.success(t('designer.agent.autoApplied', { count: proposalChangeCount(proposal) }), {
      description: t('designer.agent.autoAppliedHint'),
      action: { label: t('designer.agent.undoChange'), onClick: () => actions.undo() },
      cancel: {
        label: t('designer.agent.viewProposal'),
        onClick: () => setOpenProposal({ proposal, conversationId, messageId: proposal.messageId, applied: true }),
      },
    })
    return true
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
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border/70 px-2">
          <SimpleTooltip
            content={
              view === 'list'
                ? t('designer.agent.conversations.backToChat')
                : t('designer.agent.conversations.showHistory')
            }
          >
            <Toggle
              size="xs"
              className="relative size-7 p-0 data-[state=on]:bg-secondary data-[state=on]:text-secondary-foreground"
              pressed={view === 'list'}
              onPressedChange={(pressed) => setView(pressed ? 'list' : 'chat')}
              aria-label={
                view === 'list'
                  ? t('designer.agent.conversations.backToChat')
                  : t('designer.agent.conversations.showHistory')
              }
            >
              {view === 'list' ? <ArrowLeft size={14} /> : <History size={14} />}
              {view === 'chat' && unreadIds.size > 0 && (
                <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              )}
            </Toggle>
          </SimpleTooltip>
          <SimpleTooltip content={conversationTitle}>
            <p className="min-w-0 flex-1 truncate text-2xs font-medium">
              {view === 'list' ? t('designer.agent.conversations.history') : conversationTitle}
            </p>
          </SimpleTooltip>
          {otherBusyCount > 0 && (
            <Badge variant="primary" className="shrink-0">
              {t('designer.agent.conversations.runningCount', { count: otherBusyCount })}
            </Badge>
          )}
          <SimpleTooltip content={t('designer.agent.conversations.startNewChat')}>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              onClick={() => selectConversation(null)}
              aria-label={t('designer.agent.conversations.startNewChat')}
            >
              <Plus size={14} />
            </Button>
          </SimpleTooltip>
        </div>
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
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
          {activeId && messagesQuery.isLoading ? (
            <p role="status" className="text-center text-xs text-muted-foreground">
              {t('designer.agent.conversations.loadingMessages')}
            </p>
          ) : activeId && messagesQuery.error ? (
            <p role="alert" className="text-center text-xs text-destructive">
              {getErrorMessage(messagesQuery.error, t('designer.agent.conversations.loadError'))}
            </p>
          ) : messages.length === 0 ? (
            <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-primary/30 bg-primary/10 text-primary">
                <Bot size={20} aria-hidden="true" />
              </div>
              <h3 className="text-sm font-semibold">{t('designer.agent.howCanIHelp')}</h3>
              <div className="mt-4 grid w-full gap-1.5">
                {[
                  t('designer.agent.suggestion1'),
                  t('designer.agent.suggestion2'),
                  t('designer.agent.suggestion3'),
                ].map((suggestion) => (
                  <Button
                    key={suggestion}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-auto justify-start whitespace-normal px-2.5 py-2 text-left text-2xs font-normal"
                    onClick={() => setPrompt(suggestion)}
                  >
                    {suggestion}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4" aria-live="polite">
              {messages.map((message) => {
                const stored = message.stored
                const planOpen =
                  !!stored?.readyToDesign && !!stored.planId && !stored.planUsedAt && !plansInUse.has(stored.planId)
                const planExpired =
                  planOpen && !!stored?.planExpiresAt && new Date(stored.planExpiresAt).getTime() <= now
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
                      {sentImages[message.id] ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {sentImages[message.id].map((image) => (
                            <SimpleTooltip
                              key={image.src}
                              content={t('designer.agent.viewImage', { name: image.name })}
                            >
                              <Button
                                type="button"
                                variant="ghost"
                                className="h-14 w-14 overflow-hidden border border-primary-foreground/30 p-0 hover:opacity-90"
                                onClick={() => setZoomedImage(image)}
                                aria-label={t('designer.agent.viewImage', { name: image.name })}
                              >
                                <img src={image.src} alt="" className="h-full w-full object-cover" />
                              </Button>
                            </SimpleTooltip>
                          ))}
                        </div>
                      ) : null}
                      {!sentImages[message.id] &&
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
                                onClick={() => runner.removeQueued(activeId, message.id)}
                                aria-label={t('designer.agent.removeQueuedMessage')}
                              >
                                <X size={10} />
                              </Button>
                            </SimpleTooltip>
                          )}
                        </div>
                      )}
                      {message.status === 'failed' && message.error && (
                        <p className="mt-1 text-3xs opacity-90">{message.error}</p>
                      )}
                      {message.role === 'assistant' &&
                        message.id === messages.at(-1)?.id &&
                        canEdit &&
                        isAgentOutline(message.content) && (
                          <AgentOutlineActions
                            disabled={!activeId}
                            onBuild={() =>
                              activeId &&
                              runner.enqueue(newTask(activeId, 'auto', t('designer.agent.outline.buildPrompt'), []))
                            }
                            onAdjust={() => {
                              setPrompt(t('designer.agent.outline.adjustPrefix'))
                              textareaRef.current?.focus()
                            }}
                          />
                        )}
                      {planOpen && canEdit && !planExpired && (
                        <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border pt-2">
                          <Button size="sm" className="h-7 text-3xs" onClick={() => stored && startDesign(stored)}>
                            <Sparkles size={12} /> {t('designer.agent.startDesign')}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-3xs"
                            onClick={() => {
                              setPrompt(t('designer.agent.adjustPlanPrefix'))
                              textareaRef.current?.focus()
                            }}
                          >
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
                              setOpenProposal({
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
              })}
            </div>
          )}
        </div>
      )}

      {view === 'chat' && (requestId || queuedCount > 0) && activeId && (
        <div className="flex items-center gap-2 border-t border-border/70 px-3 py-2 text-3xs text-muted-foreground">
          <span role="status" className="min-w-0 flex-1 truncate">
            {requestId
              ? cancelling
                ? t('designer.agent.progress.stopping')
                : recoveredTask || run.phase === 'responding'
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
              onClick={stopRequest}
              disabled={cancelling}
            >
              <Square size={10} fill="currentColor" /> {t('designer.stop')}
            </Button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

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
                      onClick={() => setZoomedImage({ src: attachment.previewUrl, name: attachment.file.name })}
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
                    onClick={() => removeAttachment(index)}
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
                          onClick={() => deselectWidget(widget.id)}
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
                    onClick={() => actions.clearSelection()}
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
            onChange={(event) => setPrompt(event.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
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
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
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
                disabled={isApplying || !settingsQuery.data}
                onClick={() => setSettingsOpen(true)}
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
                  onClick={() => void submitComposer(true)}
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
                onClick={() => void submitComposer(false)}
                aria-label={requestId ? t('designer.agent.addRequestToQueue') : t('designer.agent.sendMessage')}
              >
                <ArrowUp size={14} />
              </Button>
            </SimpleTooltip>
          </div>
        </div>
      </div>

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
          applying={applyProposalMutation.isPending}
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
