import type { DesignerWidget, WidgetBindingType, WidgetConfig } from '@/features/widgets/types'
import type { Screen, ScreenPayload } from './screen.types'

export interface SaveScreenBindingPayload {
  id?: string
  tagId: string
  property: string
  bindingType?: WidgetBindingType
  transform?: WidgetConfig
  config?: WidgetConfig
  expression?: string
}

export interface SaveScreenActionPayload {
  id?: string
  event: string
  action?: string
  type?: string
  target?: string
  config?: WidgetConfig
}

export interface SaveScreenWidgetPayload {
  id?: string
  name: string
  type: string
  parentWidgetId?: string | null
  position: {
    x: number
    y: number
    width: number
    height: number
    rotation: number
    zIndex: number
  }
  visible?: boolean
  locked?: boolean
  config?: Record<string, unknown>
  bindings?: SaveScreenBindingPayload[]
  actions?: SaveScreenActionPayload[]
}

/** Body of `PUT /screens/:id/design`: the whole screen document at once. */
export interface SaveScreenDesignPayload {
  /** Locale whose texts the widgets contain; other locales are stored as translations. */
  editingLocale?: string
  /** Retained for compatibility; the server applies last-write-wins. */
  expectedVersion?: number
  screen?: Partial<ScreenPayload>
  widgets: SaveScreenWidgetPayload[]
}

export type SavedScreenDesign = Screen & { widgets: DesignerWidget[] }
