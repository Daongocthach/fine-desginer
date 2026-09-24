import { useQuery } from '@tanstack/react-query'
import { designerAgentApi } from '@/api/designer-agent.api'

export const designerAgentKeys = {
  context: (screenId: string) => ['designer-agent', 'context', screenId] as const,
}

export function useDesignerAgentContext(screenId?: string) {
  return useQuery({
    queryKey: designerAgentKeys.context(screenId ?? ''),
    queryFn: () => designerAgentApi.getContext(screenId!),
    enabled: Boolean(screenId),
    staleTime: 30_000,
  })
}
