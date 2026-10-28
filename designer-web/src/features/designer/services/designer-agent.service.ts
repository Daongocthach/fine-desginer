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
  McpDraft,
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

/** Submit once; polling can disappear without stopping the server-owned job. */
export async function sendDesignerAgentChat(
  screenId: string,
  input: AgentChatInput,
  signal?: AbortSignal,
  onAccepted?: () => void,
) {
  await api.post<{ requestId: string }>(`${base(screenId)}/chat/jobs`, input, { signal })
  onAccepted?.()
  for (;;) {
    signal?.throwIfAborted()
    const job = await api.get<{
      status: 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED' | 'CANCELLED'
      result?: AgentChatResponse
      error?: string
    }>(`${base(screenId)}/chat/${input.requestId}/job`, { signal })
    if (job.status === 'DONE' && job.result) return job.result
    if (job.status === 'CANCELLED') throw new DOMException('Aborted', 'AbortError')
    if (job.status === 'FAILED') throw new Error(job.error)
    await new Promise<void>((resolve, reject) => {
      const abort = () => {
        window.clearTimeout(timer)
        signal?.removeEventListener('abort', abort)
        reject(new DOMException('Aborted', 'AbortError'))
      }
      const timer = window.setTimeout(() => {
        signal?.removeEventListener('abort', abort)
        resolve()
      }, 1500)
      signal?.addEventListener('abort', abort, { once: true })
      if (signal?.aborted) abort()
    })
  }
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

const mcpDraftBase = (screenId: string) => `/mcp-drafts/screens/${screenId}`

/** The current user's pending MCP draft of the screen, as a proposal. */
export function getMcpDraft(screenId: string, signal?: AbortSignal) {
  return api.get<McpDraft>(mcpDraftBase(screenId), { signal })
}

/** Saves the reviewed MCP draft; 409 when the client changed it since. */
export function applyMcpDraft(screenId: string, draftRevision: number) {
  return api.post<AppliedAgentDesign>(`${mcpDraftBase(screenId)}/apply`, { draftRevision })
}

export function discardMcpDraft(screenId: string) {
  return api.delete<{ discarded: boolean }>(mcpDraftBase(screenId))
}
