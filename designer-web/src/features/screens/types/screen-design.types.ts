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
  /** Position in the chain of the same event (0 runs first). */
  sortOrder?: number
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
  /**
   * `designVersion` the edited copy is based on. The server rejects the save
   * with 409 `DESIGN_VERSION_CONFLICT` when the screen changed since then.
   */
  expectedVersion?: number
  /**
   * Collaboration peer id of the saving editor; other editors of the screen
   * that already show its changes adopt the new version without reloading.
   */
  clientId?: string
  screen?: Partial<ScreenPayload>
  widgets: SaveScreenWidgetPayload[]
}

export type SavedScreenDesign = Screen & { widgets: DesignerWidget[] }
