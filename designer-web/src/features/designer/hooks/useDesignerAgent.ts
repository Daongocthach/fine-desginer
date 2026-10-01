import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { screenKeys } from '@/features/screens/screens.keys'
import { widgetKeys } from '@/features/widgets/widgets.keys'
import { designerAgentKeys } from '../designer.keys'
import {
  applyDesignerAgentProposal,
  cancelDesignerAgentChat,
  getDesignerAgentContext,
  getDesignerAgentSettings,
  sendDesignerAgentChat,
} from '../services'
import type { AgentChatInput, ApplyAgentProposalInput } from '../types'

export function useAgentSettings(screenId: string) {
  return useQuery({
    queryKey: designerAgentKeys.settings(screenId),
    queryFn: ({ signal }) => getDesignerAgentSettings(screenId, signal),
    staleTime: 30_000,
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

export function useAgentChat(screenId: string) {
  return useMutation({
    mutationFn: ({ input, signal }: { input: AgentChatInput; signal?: AbortSignal }) =>
      sendDesignerAgentChat(screenId, input, signal),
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
    onSuccess: (screen) => {
      queryClient.setQueryData(screenKeys.detail(screen.id), screen)
      queryClient.setQueryData(widgetKeys.screen(screen.id), screen.widgets)
      void queryClient.invalidateQueries({ queryKey: designerAgentKeys.context(screenId) })
    },
  })
}
