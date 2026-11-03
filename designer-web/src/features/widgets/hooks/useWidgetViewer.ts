import { createContext, useContext } from 'react'

export interface WidgetViewerContextValue {
  name: string | null
  /** Role code of the signed-in account (`textSource: "viewerRole"`). */
  role?: string | null
}

export const WidgetViewerContext = createContext<WidgetViewerContextValue | null>(null)

export function useWidgetViewer(): WidgetViewerContextValue | null {
  return useContext(WidgetViewerContext)
}
