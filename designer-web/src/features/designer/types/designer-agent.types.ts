import type { SavedScreenDesign, SaveScreenDesignPayload } from '@/features/screens/types'
import type { DesignerWidget, WidgetConfig } from '@/features/widgets/types'
import type { DesignerScreen } from './designer.types'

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
  requestId: string
  mode: 'discuss' | 'design'
  approvedPlanId?: string
  prompt: string
  model?: string
  revision: number
  baseVersion: number
  draft: SaveScreenDesignPayload
  skills: AgentSkill[]
  history?: { role: 'user' | 'assistant'; content: string }[]
  images?: string[]
}

export type AgentDesignOperation =
  | { type: 'ADD_WIDGET'; widget: SaveScreenDesignPayload['widgets'][number] }
  | { type: 'UPDATE_WIDGET'; widgetId: string; widget: SaveScreenDesignPayload['widgets'][number] }
  | { type: 'REMOVE_WIDGET'; widgetId: string }
  | { type: 'UPDATE_SCREEN'; screen: NonNullable<SaveScreenDesignPayload['screen']> }

export interface AgentProposal {
  kind: 'proposal'
  valid: boolean
  warnings: string[]
  model: string
  revision: number
  baseVersion: number
  operations: AgentDesignOperation[]
  appliedSkills: string[]
  normalizedProposal: { assistantMessage: string; design: SaveScreenDesignPayload }
}

export interface ApplyAgentProposalInput {
  baseVersion: number
  operations: AgentDesignOperation[]
}

export interface AgentMessageResponse {
  kind: 'message'
  message: string
  readyToDesign: boolean
  planId?: string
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

/** The design stored after applying a proposal. */
export type AppliedAgentDesign = SavedScreenDesign
