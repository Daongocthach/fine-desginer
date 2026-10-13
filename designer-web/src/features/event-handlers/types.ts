import type { WidgetAction, WidgetConfig } from '@/features/widgets/types'

/**
 * Action of the chain of a screen event (SCREEN_OPEN, SCREEN_CLOSE, TIMER;
 * `screenId` set) or a project event (RUNTIME_START, TAG_CHANGE; `screenId`
 * null). Same action model as widget actions.
 */
export interface EventHandler extends WidgetAction {
  id: string
  projectId?: string
  screenId: string | null
  event: string
  action: string
}

export interface EventHandlerInput {
  id?: string
  event: string
  action: string
  target?: string
  config?: WidgetConfig
  sortOrder?: number
}
