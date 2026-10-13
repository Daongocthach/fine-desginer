import { createContext, useContext } from 'react'

export interface NavigationSelectionContextValue {
  /** Screen the runtime canvas is showing; a navigation button targeting it is the active one. */
  screenId?: string
  /** Button picked last in each group (keyed by parent widget id), for buttons without a target screen. */
  selected: Record<string, string>
  select: (groupId: string, widgetId: string) => void
}

/** Runtime/preview only: lets navigation buttons (template sidebars, menus) show which item is current. */
export const NavigationSelectionContext = createContext<NavigationSelectionContextValue | null>(null)

export function useNavigationSelection() {
  return useContext(NavigationSelectionContext)
}
