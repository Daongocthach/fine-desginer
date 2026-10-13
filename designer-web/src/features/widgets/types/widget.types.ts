/**
 * Widget types accepted by the Designer. The API catalog uses upper-case
 * identifiers; lower-case aliases are retained for old local JSON documents.
 */
export type WidgetType =
  | 'HTML'
  | 'TEXT'
  | 'BUTTON'
  | 'IMAGE'
  | 'IMAGE_CHANGER'
  | 'RECTANGLE'
  | 'ELLIPSE'
  | 'TRIANGLE'
  | 'LINE'
  | 'INDICATOR'
  | 'LED'
  | 'GAUGE'
  | 'CHART'
  | 'AREA_CHART'
  | 'PIE_CHART'
  | 'DONUT_CHART'
  | 'SCATTER_CHART'
  | 'PANEL'
  | 'GROUP'
  | 'ICON'
  | 'POPUP'
  | 'NUMERIC_VALUE'
  | 'NUMERIC_INPUT'
  | 'TEXT_INPUT'
  | 'SELECT'
  | 'RADIO'
  | 'RADIO_GROUP'
  | 'CHECKBOX'
  | 'CHECKBOX_GROUP'
  | 'ROCKER_BUTTON'
  | 'PROGRESS_BAR'
  | 'LINEAR_GAUGE'
  | 'DURATION_DISPLAY'
  | 'QUALITY_DISPLAY'
  | 'SWITCH'
  | 'TOGGLE_BUTTON'
  | 'PUSH_BUTTON'
  | 'PUMP'
  | 'MOTOR'
  | 'VALVE'
  | 'PIPE'
  | 'FAN'
  | 'TANK'
  | 'ALARM_INFO'
  | 'LANGUAGE_SELECTOR'
  | 'OPC_UA_DASHBOARD'
  | 'DATETIME'
  | 'text'
  | 'button'
  | 'image'
  | 'rectangle'
  | 'ellipse'
  | 'line'
  | 'indicator'
  | 'led'
  | 'gauge'
  | 'chart'
  | 'panel'
  | 'group'
  | 'icon'
  | 'popup'
  | 'numeric_value'
  | 'numeric_input'
  | 'radio'
  | 'progress_bar'
  | 'switch'
  | 'toggle_button'
  | 'push_button'
  | 'pump'
  | 'motor'
  | 'valve'
  | 'pipe'
  | 'fan'
  | 'tank'
  | 'datetime'
  | (string & {})

export type WidgetConfig = Record<string, unknown>

export type WidgetBindingType = 'READ' | 'WRITE' | 'TWO_WAY'

export interface DesignerTag {
  id: string
  datasourceId?: string
  projectId?: string
  externalId?: string
  name: string
  address?: string
  dataType?: string
  access?: string
  unit?: string | null
  config?: WidgetConfig
  datasource?: { id?: string }
}

/** Geometry in screen pixels; `x`/`y` are the top-left corner relative to the screen. */
export interface WidgetPosition {
  x: number
  y: number
  width: number
  height: number
  rotation: number
  zIndex: number
}

export interface WidgetBinding {
  id?: string
  widgetId?: string
  property?: string
  tagId?: string
  bindingType?: WidgetBindingType
  /** API returns this persisted JSON as `config`. */
  config?: WidgetConfig
  /** Create/update DTO accepts this alias and the server stores it as config. */
  transform?: WidgetConfig
  tag?: DesignerTag
  expression?: string
  [key: string]: unknown
}

export interface WidgetAction {
  id?: string
  widgetId?: string
  event?: string
  /** Persisted API field. */
  action?: string
  /** Designer JSON alias accepted by the API. */
  type?: string
  target?: string | null
  config?: WidgetConfig
  /** Position in the chain of actions of the same event (0 runs first). */
  sortOrder?: number
  [key: string]: unknown
}

export interface WidgetDefinition {
  type: string
  name?: string
  category?: string
  icon?: string | null
  defaultWidth?: number
  defaultHeight?: number
  defaultConfig?: WidgetConfig
  propertySchema?: unknown
  isActive?: boolean
}

export interface DesignerWidget extends WidgetPosition {
  id: string
  screenId?: string
  type: WidgetType
  name?: string
  parentWidgetId?: string | null
  visible?: boolean
  locked?: boolean
  config: WidgetConfig
  bindings?: WidgetBinding[]
  actions?: WidgetAction[]
  definition?: WidgetDefinition
  /** Legacy alias accepted when importing old local JSON. */
  props?: WidgetConfig
  createdAt?: string
  updatedAt?: string
}

export interface WidgetCreateInput {
  id?: string
  screenId?: string
  type: WidgetType
  name?: string
  parentWidgetId?: string | null
  position?: Partial<WidgetPosition>
  x?: number
  y?: number
  width?: number
  height?: number
  rotation?: number
  zIndex?: number
  visible?: boolean
  locked?: boolean
  config?: WidgetConfig
  props?: WidgetConfig
  bindings?: WidgetBinding[]
  actions?: WidgetAction[]
}

export type WidgetPatch = Partial<Omit<DesignerWidget, 'id' | 'config'>> & { config?: WidgetConfig }
