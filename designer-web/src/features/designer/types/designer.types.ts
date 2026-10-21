import type { DesignerWidget } from '@/features/widgets/types'

/** The screen being edited, as the designer keeps it; sizes are in screen pixels. */
export interface DesignerScreen {
  id: string
  projectId?: string
  name?: string
  description?: string | null
  type?: 'PAGE'
  isStartup?: boolean
  width: number
  height: number
  background?: string | null
  config?: Record<string, unknown>
  /** Server version of the design this document is based on. */
  designVersion?: number
}

/** Main tabs of the left (project) sidebar. */
export type ProjectSidebarTab =
  | 'widgets'
  | 'components'
  | 'templates'
  | 'screens'
  | 'communication'
  | 'database'
  | 'tags'
  | 'code'
  | 'alarms'
  | 'languages'
  | 'access'
  | 'settings'
  | 'agent'
  | 'data'

/** Main tabs of the right sidebar. */
export type RightSidebarTab = 'design' | 'operation' | 'layers' | 'problems'
/** Tabs whose content is the inspector of the selection (or of the screen). */
export type InspectorTab = Exclude<RightSidebarTab, 'layers' | 'problems'>

/** A screen together with its widgets, e.g. one undo/redo history entry. */
export interface DesignerSnapshot {
  screen: DesignerScreen | null
  widgets: DesignerWidget[]
}
