import { api } from '@/services/api'
import type {
  AgentChatInput,
  AgentChatResponse,
  AgentSettings,
  AppliedAgentDesign,
  ApplyAgentProposalInput,
  DesignerAgentContext,
} from '../types'

const base = (screenId: string) => `/designer-agent/screens/${screenId}`

export function getDesignerAgentContext(screenId: string, signal?: AbortSignal) {
  return api.get<DesignerAgentContext>(`${base(screenId)}/context`, { signal })
}

export function getDesignerAgentSettings(screenId: string, signal?: AbortSignal) {
  return api.get<AgentSettings>(`${base(screenId)}/settings`, { signal })
}

export function sendDesignerAgentChat(screenId: string, input: AgentChatInput, signal?: AbortSignal) {
  return api.post<AgentChatResponse>(`${base(screenId)}/chat`, input, { signal })
}

export function cancelDesignerAgentChat(screenId: string, requestId: string, signal?: AbortSignal) {
  return api.post<{ cancelled: boolean }>(`${base(screenId)}/chat/${requestId}/cancel`, undefined, { signal })
}

export function applyDesignerAgentProposal(screenId: string, input: ApplyAgentProposalInput) {
  return api.post<AppliedAgentDesign>(`${base(screenId)}/apply`, input)
}
