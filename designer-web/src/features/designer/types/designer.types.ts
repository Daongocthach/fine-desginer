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

/** A screen together with its widgets, e.g. one undo/redo history entry. */
export interface DesignerSnapshot {
  screen: DesignerScreen | null
  widgets: DesignerWidget[]
}
