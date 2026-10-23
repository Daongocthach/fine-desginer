import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { screenKeys } from '@/features/screens/screens.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { tagKeys } from '@/features/tags/tags.keys'
import { projectKeys } from '@/features/projects/projects.keys'
import { designerAgentKeys } from '../designer.keys'
import {
  applyDesignerAgentProposal,
  cancelDesignerAgentChat,
  createAgentConversation,
  deleteAgentConversation,
  getDesignerAgentContext,
  getDesignerAgentProgress,
  getDesignerAgentSettings,
  getDesignerAgentUsage,
  listAgentConversations,
  listAgentMessages,
  sendDesignerAgentChat,
} from '../services'
import type { AgentChatInput, AgentConversation, AgentStoredMessage, ApplyAgentProposalInput } from '../types'

export function useAgentSettings(screenId: string) {
  return useQuery({
    queryKey: designerAgentKeys.settings(screenId),
    queryFn: ({ signal }) => getDesignerAgentSettings(screenId, signal),
    staleTime: 30_000,
    retry: false,
  })
}

/** Remaining provider quota, refreshed every minute while the panel is open. */
export function useAgentUsage(screenId: string, enabled = true) {
  return useQuery({
    queryKey: designerAgentKeys.usage(screenId),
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

/** The current user's conversations on the screen, most recent first. */
export function useAgentConversations(screenId: string, enabled = true) {
  return useQuery({
    queryKey: designerAgentKeys.conversations(screenId),
    queryFn: ({ signal }) => listAgentConversations(screenId, signal),
    enabled,
    refetchInterval: (query) =>
      query.state.data?.some((conversation) => conversation.running) ? RUNNING_POLL_MS : false,
  })
}

/**
 * Stored messages of a conversation. `pollWhileRunning` keeps refreshing while a
 * stored request is still RUNNING (for example after reloading the page).
 */
export function useAgentMessages(screenId: string, conversationId: string | null, pollWhileRunning: boolean) {
  return useQuery({
    queryKey: designerAgentKeys.messages(screenId, conversationId ?? ''),
    queryFn: ({ signal }) => listAgentMessages(screenId, conversationId ?? '', signal),
    enabled: Boolean(conversationId),
    refetchInterval: (query) =>
      pollWhileRunning &&
      query.state.data?.some((message) => message.status === 'RUNNING' || message.status === 'QUEUED')
        ? RUNNING_POLL_MS
        : false,
  })
}

export function useCreateAgentConversation(screenId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => createAgentConversation(screenId),
    onSuccess: (conversation) => {
      queryClient.setQueryData<AgentConversation[]>(designerAgentKeys.conversations(screenId), (current = []) => [
        conversation,
        ...current.filter((item) => item.id !== conversation.id),
      ])
      queryClient.setQueryData<AgentStoredMessage[]>(designerAgentKeys.messages(screenId, conversation.id), [])
    },
  })
}

export function useDeleteAgentConversation(screenId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (conversationId: string) => deleteAgentConversation(screenId, conversationId),
    onSuccess: (_result, conversationId) => {
      queryClient.setQueryData<AgentConversation[]>(designerAgentKeys.conversations(screenId), (current = []) =>
        current.filter((item) => item.id !== conversationId),
      )
      queryClient.removeQueries({ queryKey: designerAgentKeys.messages(screenId, conversationId) })
    },
  })
}

export function useAgentChat(screenId: string) {
  return useMutation({
    mutationFn: ({
      input,
      signal,
      onAccepted,
    }: {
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
    mutationFn: (input: ApplyAgentProposalInput) => applyDesignerAgentProposal(screenId, input),
    retry: false,
    onSuccess: (screen, input) => {
      queryClient.setQueryData(screenKeys.detail(screen.id), screen)
      queryClient.setQueryData(widgetKeys.screen(screen.id), screen.widgets)
      void queryClient.invalidateQueries({ queryKey: designerAgentKeys.context(screenId) })
      // The proposal message is now marked applied on the server.
      if (input.messageId) void queryClient.invalidateQueries({ queryKey: designerAgentKeys.conversations(screenId) })
      // Created, renamed or deleted tags show up in the tag lists and pickers.
      if (input.tagOperations?.length) void queryClient.invalidateQueries({ queryKey: tagKeys.all })
      // New screens show up in the screen list and the navigation pickers.
      if (input.screenOperations?.length) void queryClient.invalidateQueries({ queryKey: screenKeys.all })
      // New `{t.key}` terms resolve on the canvas once the glossary is refetched.
      if (input.glossaryOperations?.length)
        void queryClient.invalidateQueries({ queryKey: projectKeys.glossary(screen.projectId) })
    },
  })
}
