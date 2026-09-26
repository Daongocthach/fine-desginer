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
  | 'LINE'
  | 'INDICATOR'
  | 'LED'
  | 'GAUGE'
  | 'CHART'
  | 'PANEL'
  | 'GROUP'
  | 'NUMERIC_VALUE'
  | 'NUMERIC_INPUT'
  | 'TEXT_INPUT'
  | 'SELECT'
  | 'RADIO_GROUP'
  | 'CHECKBOX'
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
  | 'numeric_value'
  | 'numeric_input'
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
  datasource?: {
    id?: string
    projectId?: string
    gateway?: { projectId?: string }
  }
}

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
  designVersion?: number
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

export interface DesignerSnapshot {
  screen: DesignerScreen | null
  widgets: DesignerWidget[]
}

export function normalizeWidgetType(type: string): string {
  return type.trim().toUpperCase()
}

export function createWidgetId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `widget-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function normalizeWidget(widget: DesignerWidget | WidgetCreateInput): DesignerWidget {
  const position = 'position' in widget ? widget.position : undefined
  const config = widget.config ?? widget.props ?? {}
  return {
    id: widget.id ?? createWidgetId(),
    screenId: widget.screenId,
    type: normalizeWidgetType(widget.type) as WidgetType,
    name: widget.name ?? normalizeWidgetType(widget.type),
    parentWidgetId: widget.parentWidgetId ?? null,
    x: position?.x ?? widget.x ?? 0,
    y: position?.y ?? widget.y ?? 0,
    width: position?.width ?? widget.width ?? 100,
    height: position?.height ?? widget.height ?? 100,
    rotation: position?.rotation ?? widget.rotation ?? 0,
    zIndex: position?.zIndex ?? widget.zIndex ?? 0,
    visible: widget.visible ?? true,
    locked: widget.locked ?? false,
    config,
    bindings: widget.bindings ?? [],
    actions: widget.actions ?? [],
    definition: 'definition' in widget ? widget.definition : undefined,
    createdAt: 'createdAt' in widget ? widget.createdAt : undefined,
    updatedAt: 'updatedAt' in widget ? widget.updatedAt : undefined,
  }
}
