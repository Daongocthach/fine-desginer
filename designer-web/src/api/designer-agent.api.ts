import { httpClient } from './http-client'
import type { DesignerScreen, DesignerWidget, WidgetConfig } from '@/features/designer/designer.types'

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
}
