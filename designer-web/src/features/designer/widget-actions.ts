import type { WidgetAction } from './designer.types'

export const WIDGET_EVENT_CLICK = 'CLICK'
export const WIDGET_ACTION_NAVIGATE_SCREEN = 'NAVIGATE_SCREEN'
export const WIDGET_ACTION_OPEN_POPUP = 'OPEN_POPUP'
export const WIDGET_ACTION_CLOSE_POPUP = 'CLOSE_POPUP'

function normalizeActionName(value?: string) {
  return value?.trim().toUpperCase()
}

export function getWidgetActionName(action?: WidgetAction) {
  return normalizeActionName(action?.action ?? action?.type)
}

export function isClickScreenAction(action: WidgetAction) {
  if (normalizeActionName(action.event) !== WIDGET_EVENT_CLICK) return false
  return [WIDGET_ACTION_NAVIGATE_SCREEN, WIDGET_ACTION_OPEN_POPUP, WIDGET_ACTION_CLOSE_POPUP].includes(
    getWidgetActionName(action) ?? '',
  )
}

export function findClickScreenAction(actions?: WidgetAction[]) {
  return actions?.find(isClickScreenAction)
}

// Compatibility aliases for callers that only need page navigation.
export function isClickNavigationAction(action: WidgetAction) {
  return (
    normalizeActionName(action.event) === WIDGET_EVENT_CLICK &&
    getWidgetActionName(action) === WIDGET_ACTION_NAVIGATE_SCREEN
  )
}

export function findClickNavigationAction(actions?: WidgetAction[]) {
  return actions?.find(isClickNavigationAction)
}
