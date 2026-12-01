import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { screenKeys } from '@/features/screens/screens.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { tagKeys } from '@/features/tags/tags.keys'
import { projectKeys } from '@/features/projects/projects.keys'
import { designerAgentKeys } from '../designer.keys'
import {
  applyDesignerAgentProposal,
  applyMcpDraft,
  cancelDesignerAgentChat,
  createAgentConversation,
  deleteAgentConversation,
  discardMcpDraft,
  getDesignerAgentContext,
  getDesignerAgentProgress,
  getDesignerAgentSettings,
  getDesignerAgentUsage,
  getMcpDraft,
  listAgentConversations,
  listAgentMessages,
  sendDesignerAgentChat,
} from '../services'
import type {
  AgentChatInput,
  AgentConversation,
  AgentProposal,
  AgentStoredMessage,
  AppliedAgentDesign,
  ApplyAgentProposalInput,
  McpDraft,
} from '../types'

export function useAgentSettings(screenId: string) {
  return useQuery({
    queryKey: designerAgentKeys.settings(),
    queryFn: ({ signal }) => getDesignerAgentSettings(screenId, signal),
    staleTime: 5 * 60_000,
    retry: false,
  })
}

/** Remaining provider quota, refreshed every minute while the panel is open. */
export function useAgentUsage(screenId: string, enabled = true) {
  return useQuery({
    queryKey: designerAgentKeys.usage(),
    queryFn: ({ signal }) => getDesignerAgentUsage(screenId, signal),
    enabled,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
  })
}

export function useDesignerAgentContext(screenId?: string) {
  return useQuery({
    queryKey: designerAgentKeys.context(screenId ?? ''),
    queryFn: ({ signal }) => getDesignerAgentContext(screenId ?? '', signal),
    enabled: Boolean(screenId),
    staleTime: 30_000,
  })
}

/** Polling interval of the assistant's tool steps while a request runs. */
const PROGRESS_POLL_MS = 1500

/** Tool steps of the request in progress, refreshed while it runs. */
export function useAgentProgress(screenId: string, requestId: string | undefined) {
  return useQuery({
    queryKey: designerAgentKeys.progress(screenId, requestId ?? ''),
    queryFn: ({ signal }) => getDesignerAgentProgress(screenId, requestId ?? '', signal),
    enabled: Boolean(requestId),
    refetchInterval: (query) => (query.state.data?.running === false ? false : PROGRESS_POLL_MS),
    retry: false,
  })
}

/** Polling interval while the server still processes a request this tab does not track. */
const RUNNING_POLL_MS = 3000

/** The current user's conversations in the project of the screen, most recent first. */
export function useAgentConversations(screenId: string, projectId: string, enabled = true) {
  return useQuery({
    queryKey: designerAgentKeys.conversations(projectId),
    queryFn: ({ signal }) => listAgentConversations(screenId, signal),
    enabled: enabled && Boolean(projectId),
    refetchInterval: (query) =>
      query.state.data?.some((conversation) => conversation.running) ? RUNNING_POLL_MS : false,
  })
}

/**
 * Stored messages of a conversation. `pollWhileRunning` keeps refreshing while a
 * stored request is still RUNNING (for example after reloading the page).
 */
export function useAgentMessages(
  screenId: string,
  projectId: string,
  conversationId: string | null,
  pollWhileRunning: boolean,
) {
  return useQuery({
    queryKey: designerAgentKeys.messages(projectId, conversationId ?? ''),
    queryFn: ({ signal }) => listAgentMessages(screenId, conversationId ?? '', signal),
    enabled: Boolean(conversationId && projectId),
    refetchInterval: (query) =>
      pollWhileRunning &&
      query.state.data?.some((message) => message.status === 'RUNNING' || message.status === 'QUEUED')
        ? RUNNING_POLL_MS
        : false,
  })
}

export function useCreateAgentConversation(screenId: string, projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => createAgentConversation(screenId),
    onSuccess: (conversation) => {
      queryClient.setQueryData<AgentConversation[]>(designerAgentKeys.conversations(projectId), (current = []) => [
        conversation,
        ...current.filter((item) => item.id !== conversation.id),
      ])
      queryClient.setQueryData<AgentStoredMessage[]>(designerAgentKeys.messages(projectId, conversation.id), [])
    },
  })
}

export function useDeleteAgentConversation(screenId: string, projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (conversationId: string) => deleteAgentConversation(screenId, conversationId),
    onSuccess: (_result, conversationId) => {
      queryClient.setQueryData<AgentConversation[]>(designerAgentKeys.conversations(projectId), (current = []) =>
        current.filter((item) => item.id !== conversationId),
      )
      queryClient.removeQueries({ queryKey: designerAgentKeys.messages(projectId, conversationId) })
    },
  })
}

/** Sends a request from `screenId`: the screen it designs, which the user may leave while it runs. */
export function useAgentChat() {
  return useMutation({
    mutationFn: ({
      screenId,
      input,
      signal,
      onAccepted,
    }: {
      screenId: string
      input: AgentChatInput
      signal?: AbortSignal
      onAccepted?: () => void
    }) => sendDesignerAgentChat(screenId, input, signal, onAccepted),
    retry: false,
  })
}

export function useCancelAgentChat(screenId: string) {
  return useMutation({
    mutationFn: ({ requestId, signal }: { requestId: string; signal?: AbortSignal }) =>
      cancelDesignerAgentChat(screenId, requestId, signal),
    retry: false,
  })
}

/**
 * Applying a proposal saves the design on the server; the screen and widget
 * caches take its copy. The context refetch is not awaited so the canvas gets
 * the result immediately.
 */
export function useApplyAgentProposal(screenId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    /** `targetScreenId`: the screen the proposal was made on, when it is not the open one. */
    mutationFn: ({ targetScreenId, ...input }: ApplyAgentProposalInput & { targetScreenId?: string }) =>
      applyDesignerAgentProposal(targetScreenId ?? screenId, input),
    retry: false,
    onSuccess: (screen, input) => {
      cacheAppliedProposal(queryClient, input.targetScreenId ?? screenId, screen, input)
      // The proposal message is now marked applied on the server.
      if (input.messageId)
        void queryClient.invalidateQueries({ queryKey: designerAgentKeys.conversations(screen.projectId) })
    },
  })
}

/** Caches the design saved by an applied proposal and refetches what it changed. */
function cacheAppliedProposal(
  queryClient: QueryClient,
  screenId: string,
  screen: AppliedAgentDesign,
  proposal: Pick<
    ApplyAgentProposalInput,
    'tagOperations' | 'screenOperations' | 'glossaryOperations' | 'screenDesigns'
  >,
) {
  queryClient.setQueryData(screenKeys.detail(screen.id), screen)
  queryClient.setQueryData(widgetKeys.screen(screen.id), screen.widgets)
  void queryClient.invalidateQueries({ queryKey: designerAgentKeys.context(screenId) })
  // Other screens the proposal saved are refetched when opened.
  for (const other of screen.otherScreens ?? []) {
    void queryClient.invalidateQueries({ queryKey: screenKeys.detail(other.id) })
    void queryClient.invalidateQueries({ queryKey: widgetKeys.screen(other.id) })
    void queryClient.invalidateQueries({ queryKey: designerAgentKeys.context(other.id) })
  }
  // Created, renamed or deleted tags show up in the tag lists and pickers.
  if (proposal.tagOperations?.length) void queryClient.invalidateQueries({ queryKey: tagKeys.all })
  // New screens show up in the screen list and the navigation pickers.
  if (proposal.screenOperations?.length || proposal.screenDesigns?.length)
    void queryClient.invalidateQueries({ queryKey: screenKeys.all })
  // New `{t.key}` terms resolve on the canvas once the glossary is refetched.
  if (proposal.glossaryOperations?.length)
    void queryClient.invalidateQueries({ queryKey: projectKeys.glossary(screen.projectId) })
}

/**
 * The current user's pending MCP draft of the screen. Refetched when the
 * collaboration socket reports an `agent-drafts` change.
 */
export function useMcpDraft(screenId: string, enabled = true) {
  return useQuery({
    queryKey: designerAgentKeys.mcpDraft(screenId),
    queryFn: ({ signal }) => getMcpDraft(screenId, signal),
    enabled,
    retry: false,
  })
}

const NO_MCP_DRAFT: McpDraft = { proposal: null, draftRevision: null }

export function useApplyMcpDraft(screenId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ draftRevision }: { draftRevision: number; proposal: AgentProposal }) =>
      applyMcpDraft(screenId, draftRevision),
    retry: false,
    onSuccess: (screen, { proposal }) => {
      queryClient.setQueryData(designerAgentKeys.mcpDraft(screenId), NO_MCP_DRAFT)
      cacheAppliedProposal(queryClient, screenId, screen, proposal)
    },
    // A draft changed since the review (409) is shown again.
    onError: () => void queryClient.invalidateQueries({ queryKey: designerAgentKeys.mcpDraft(screenId) }),
  })
}

export function useDiscardMcpDraft(screenId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => discardMcpDraft(screenId),
    retry: false,
    onSuccess: () => queryClient.setQueryData(designerAgentKeys.mcpDraft(screenId), NO_MCP_DRAFT),
  })
}
