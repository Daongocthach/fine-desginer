import { api } from '@/services/api'
import type {
  AgentChatInput,
  AgentChatResponse,
  AgentConversation,
  AgentProgress,
  AgentSettings,
  AgentStoredMessage,
  AgentUsage,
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

export function getDesignerAgentUsage(screenId: string, signal?: AbortSignal) {
  return api.get<AgentUsage>(`${base(screenId)}/usage`, { signal })
}

export function sendDesignerAgentChat(screenId: string, input: AgentChatInput, signal?: AbortSignal) {
  return api.post<AgentChatResponse>(`${base(screenId)}/chat`, input, { signal })
}

export function cancelDesignerAgentChat(screenId: string, requestId: string, signal?: AbortSignal) {
  return api.post<{ cancelled: boolean }>(`${base(screenId)}/chat/${requestId}/cancel`, undefined, { signal })
}

/** Tool steps of a request the server is still processing. */
export function getDesignerAgentProgress(screenId: string, requestId: string, signal?: AbortSignal) {
  return api.get<AgentProgress>(`${base(screenId)}/chat/${requestId}/progress`, { signal })
}

export function listAgentConversations(screenId: string, signal?: AbortSignal) {
  return api.get<AgentConversation[]>(`${base(screenId)}/conversations`, { signal })
}

export function createAgentConversation(screenId: string, title?: string) {
  return api.post<AgentConversation>(`${base(screenId)}/conversations`, title ? { title } : {})
}

export function deleteAgentConversation(screenId: string, conversationId: string) {
  return api.delete<{ deleted: boolean }>(`${base(screenId)}/conversations/${conversationId}`)
}

export function listAgentMessages(screenId: string, conversationId: string, signal?: AbortSignal) {
  return api.get<AgentStoredMessage[]>(`${base(screenId)}/conversations/${conversationId}/messages`, { signal })
}

export function applyDesignerAgentProposal(screenId: string, input: ApplyAgentProposalInput) {
  return api.post<AppliedAgentDesign>(`${base(screenId)}/apply`, input)
}
