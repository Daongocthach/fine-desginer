import type { ReactNode } from 'react'
import type { DesignerWidget, WidgetConfig, WidgetPatch } from '@/features/widgets/types'

export interface WidgetDesignPanelProps {
  widget: DesignerWidget
  widgets: DesignerWidget[]
  onChange: (patch: WidgetPatch) => void
  /** `options.historyGroup` overrides the default undo grouping (one step per edited key set). */
  onConfigChange: (patch: WidgetConfig, options?: { historyGroup?: string }) => void
  onImageUpload?: (file: File) => Promise<string>
  projectId?: string
}

export interface TypeDesignProps extends WidgetDesignPanelProps {
  layout: ReactNode
  effects: ReactNode
}
