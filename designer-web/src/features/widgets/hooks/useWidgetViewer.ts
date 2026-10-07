import { createContext, useContext } from 'react'

export interface WidgetViewerContextValue {
  name: string | null
}

export const WidgetViewerContext = createContext<WidgetViewerContextValue | null>(null)

export function useWidgetViewer(): WidgetViewerContextValue | null {
  return useContext(WidgetViewerContext)
}
