import type { WidgetAction } from './designer.types'

export const WIDGET_EVENT_CLICK = 'CLICK'
export const WIDGET_ACTION_NAVIGATE_SCREEN = 'NAVIGATE_SCREEN'

function normalizeActionName(value?: string) {
  return value?.trim().toUpperCase()
}

export function isClickNavigationAction(action: WidgetAction) {
  return (
    normalizeActionName(action.event) === WIDGET_EVENT_CLICK &&
    normalizeActionName(action.action ?? action.type) === WIDGET_ACTION_NAVIGATE_SCREEN
  )
}

export function findClickNavigationAction(actions?: WidgetAction[]) {
  return actions?.find(isClickNavigationAction)
}
