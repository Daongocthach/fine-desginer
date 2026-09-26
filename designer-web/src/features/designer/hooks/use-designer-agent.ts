import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { designerAgentApi, type AgentChatInput, type ApplyAgentProposalInput } from '@/api/designer-agent.api'
import { screenKeys } from '@/features/screens/use-screens'
import { widgetKeys } from '@/features/widgets/use-widgets'

export const designerAgentKeys = {
  context: (screenId: string) => ['designer-agent', 'context', screenId] as const,
  settings: (screenId: string) => ['designer-agent', 'settings', screenId] as const,
}

export function useAgentSettings(screenId: string) {
  return useQuery({
    queryKey: designerAgentKeys.settings(screenId),
    queryFn: () => designerAgentApi.settings(screenId),
    staleTime: 30000,
    retry: false,
  })
}

export function useAgentChat(screenId: string) {
  return useMutation({
    mutationFn: ({ input, signal }: { input: AgentChatInput; signal?: AbortSignal }) =>
      designerAgentApi.chat(screenId, input, signal),
    retry: false,
  })
}

export function useCancelAgentChat(screenId: string) {
  return useMutation({
    mutationFn: ({ requestId, signal }: { requestId: string; signal?: AbortSignal }) =>
      designerAgentApi.cancelChat(screenId, requestId, signal),
    retry: false,
  })
}

export function useApplyAgentProposal(screenId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: ApplyAgentProposalInput) => designerAgentApi.apply(screenId, input),
    retry: false,
    onSuccess: (screen) => {
      queryClient.setQueryData(screenKeys.detail(screen.id), screen)
      queryClient.setQueryData(widgetKeys.screen(screen.id), screen.widgets)
      void queryClient.invalidateQueries({ queryKey: designerAgentKeys.context(screenId) })
    },
  })
}

export function useDesignerAgentContext(screenId?: string) {
  return useQuery({
    queryKey: designerAgentKeys.context(screenId ?? ''),
    queryFn: () => designerAgentApi.getContext(screenId!),
    enabled: Boolean(screenId),
    staleTime: 30_000,
  })
}
