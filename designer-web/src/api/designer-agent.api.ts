import { httpClient } from './http-client'
import type { DesignerScreen, DesignerWidget, WidgetConfig } from '@/features/designer/designer.types'
import type { SaveScreenDesignPayload } from './screens.api'

export interface AgentSkill {
  id: string
  name: string
  description: string
  instructions: string
  enabled: boolean
}
export interface AgentSettings {
  connected: boolean
  message: string
  defaultModel: string
  models: { id: string; vision: boolean }[]
  defaultSkills: AgentSkill[]
}
export interface AgentChatInput {
  prompt: string
  model?: string
  revision: number
  draft: SaveScreenDesignPayload
  skills: AgentSkill[]
  history?: { role: 'user' | 'assistant'; content: string }[]
  images?: string[]
}
export interface AgentProposal {
  kind: 'proposal'
  valid: boolean
  warnings: string[]
  model: string
  revision: number
  appliedSkills: string[]
  normalizedProposal: { assistantMessage: string; design: SaveScreenDesignPayload }
}
export interface AgentMessageResponse {
  kind: 'message'
  message: string
  revision: number
  model?: string
}
export type AgentChatResponse = AgentProposal | AgentMessageResponse

export interface AgentWidgetDefinition {
  type: string
  name: string
  category: string
  description?: string | null
  defaultWidth: number
  defaultHeight: number
  defaultConfig: WidgetConfig
  propertySchema: WidgetConfig
}

export interface AgentTagResource {
  id: string
  name: string
  address: string
  dataType: string
  access: string
  unit?: string | null
  config: WidgetConfig
}

export interface DesignerAgentContext {
  protocolVersion: string
  instructions: string[]
  outputSchema: Record<string, unknown>
  screen: DesignerScreen & { widgets: DesignerWidget[] }
  widgetDefinitions: AgentWidgetDefinition[]
  tags: AgentTagResource[]
}

export const designerAgentApi = {
  getContext: (screenId: string) => httpClient<DesignerAgentContext>(`/designer-agent/screens/${screenId}/context`),
  settings: (screenId: string) => httpClient<AgentSettings>(`/designer-agent/screens/${screenId}/settings`),
  chat: (screenId: string, input: AgentChatInput) =>
    httpClient<AgentChatResponse>(`/designer-agent/screens/${screenId}/chat`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
}
