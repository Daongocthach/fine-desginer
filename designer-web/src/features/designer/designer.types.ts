export type WidgetType = 'text' | 'button' | 'image' | 'gauge' | 'chart' | 'indicator'

export interface DesignerWidget {
  id: string
  type: WidgetType
  x: number
  y: number
  width: number
  height: number
  props?: Record<string, unknown>
}
