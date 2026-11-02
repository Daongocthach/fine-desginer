import type { WidgetAction, WidgetConfig } from '@/features/widgets/types'

/**
 * Action of the chain of a screen event (SCREEN_OPEN, SCREEN_CLOSE, TIMER).
 * Same action model as widget actions. `screenId` is null only for the
 * retired project-level events of older releases, which no longer run.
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
