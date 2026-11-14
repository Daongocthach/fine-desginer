import type { TFunction } from 'i18next'
import type { DesignerTag, DesignerWidget, WidgetBinding, WidgetCreateInput } from '@/features/widgets/types'
import { SCADA_ZONE_CONFIG_KEYS } from '@/features/widgets/utils/scada-svg.utils'
import { scadaSymbolZones } from '@/features/widgets/utils/scada-symbols.utils'
import {
  SCADA_LEVEL_COLOR_KEY,
  SCADA_LEVEL_KEY,
  supportsScadaLevel,
} from '@/features/widgets/utils/scada-tank-level.utils'
import { parsePartBindingProperty } from '@/features/widgets/utils/model-3d.utils'
import { createWidgetId } from '@/features/widgets/utils/widget-model.utils'
import { aliasForTag, createTextTemplate, escapeTemplateText } from '@/features/widgets/utils/text-template'

/** Readable name of a bound property (falls back to the config key). */
export function bindingPropertyLabel(t: TFunction, property: string): string {
  // MODEL_3D part bindings (`part_0_2_color`).
  const part = parsePartBindingProperty(property)
  if (part)
    return t('designer.model3d.binding.propertyLabel', {
      property: t(`designer.model3d.binding.properties.${part.property}`),
      key: part.key,
    })
  return t(`designer.binding.properties.${property}`, { defaultValue: property })
}

/** Property a new binding of a widget type targets first. */
export function defaultBindingProperty(type?: string): string {
  switch (type?.toUpperCase()) {
    case 'TEXT':
      return 'text'
    case 'BUTTON':
    case 'PUSH_BUTTON':
    case 'NAVIGATION_BUTTON':
    case 'POPUP_BUTTON':
      return 'disabled'
    case 'PROGRESS_BAR':
    case 'SLIDER':
    case 'NUMERIC_VALUE':
    case 'INPUT':
      return 'value'
    case 'IMAGE':
      return 'src'
    case 'HTML':
      return 'url'
    case 'CHART':
    case 'REALTIME_TREND':
    case 'AREA_CHART':
    case 'PIE_CHART':
    case 'DONUT_CHART':
    case 'SCATTER_CHART':
      return 'value'
    case 'RECTANGLE':
    case 'ELLIPSE':
    case 'TRIANGLE':
      return 'fill'
    case 'LINE':
      return 'stroke'
    case 'ALARM_LIST':
      return 'rows'
    case 'TAG_TABLE':
    case 'DATA_TABLE':
    case 'HTTP_TABLE':
      return 'filterText'
    case 'PANEL':
      return 'headerExtra'
    case 'SCREEN_CONTAINER':
      return 'page'
    case 'NAV_MENU':
      return 'visible'
    case 'VIDEO':
      return 'src'
    case 'REPEATER':
      return 'items'
    default:
      return 'value'
  }
}

/** Property a new binding of `widget` targets first: a SCADA tank's liquid level, else its type's main property. */
export function defaultBindingPropertyOf(widget: Pick<DesignerWidget, 'type' | 'config'>): string {
  if (widget.type.toUpperCase() === 'ICON' && typeof widget.config.iconLevelProperty === 'string')
    return widget.config.iconLevelProperty
  if (widget.type.toUpperCase() === 'ICON' && widget.config.iconSet === 'pipe') return 'flowing'
  if (widget.type.toUpperCase() === 'ICON' && widget.config.iconSet === 'gauge') return 'value'
  if (widget.type.toUpperCase() === 'ICON' && widget.config.iconStatusEnabled === true)
    return typeof widget.config.iconStatusProperty === 'string' ? widget.config.iconStatusProperty : 'state'
  if (
    widget.type.toUpperCase() === 'ICON' &&
    widget.config.iconSet === 'scada' &&
    supportsScadaLevel(widget.config.symbol)
  )
    return SCADA_LEVEL_KEY
  return defaultBindingProperty(widget.type)
}
const INPUT_BINDABLE = ['value', 'disabled', 'visible']
const TWO_STATE_BINDABLE = ['value', 'state', 'disabled', 'visible']
const LEVEL_BINDABLE = ['value', 'color', 'visible']

/** Bindable properties per widget type: only config keys that the type's renderer really reads. */
export const BINDABLE_PROPERTIES: Readonly<Record<string, readonly string[]>> = {
  TEXT: ['text', 'color', 'visible'],
  // Web view mode (`source: url`): a tag can drive the address.
  HTML: ['url', 'visible'],
  // `value` is the tag a momentary button writes (Sprint 2 write path).
  BUTTON: ['text', 'disabled', 'value', 'badge', 'visible'],
  PUSH_BUTTON: ['text', 'disabled', 'value', 'badge', 'visible'],
  NAVIGATION_BUTTON: ['text', 'disabled', 'badge', 'visible'],
  POPUP_BUTTON: ['text', 'disabled', 'visible'],
  PROGRESS_BAR: LEVEL_BINDABLE,
  NUMERIC_VALUE: ['value', 'color', 'valueBackground', 'status', 'visible'],
  PANEL: ['headerExtra', 'visible'],
  SLIDER: INPUT_BINDABLE,
  INPUT: INPUT_BINDABLE,
  SELECT: INPUT_BINDABLE,
  CHECKBOX: INPUT_BINDABLE,
  ROCKER_BUTTON: INPUT_BINDABLE,
  SWITCH: TWO_STATE_BINDABLE,
  TOGGLE_BUTTON: TWO_STATE_BINDABLE,
  ICON: ['color', 'visible'],
  CHART: ['value', 'series', 'visible'],
  REALTIME_TREND: ['value', 'series', 'value2', 'visible'],
  AREA_CHART: ['value', 'series', 'visible'],
  PIE_CHART: ['value', 'series', 'visible'],
  DONUT_CHART: ['value', 'series', 'visible'],
  SCATTER_CHART: ['value', 'series', 'visible'],
  ALARM_LIST: ['rows', 'visible'],
  // Search text (e.g. written by a search Input) that filters the rows client-side.
  TAG_TABLE: ['filterText', 'visible'],
  DATA_TABLE: ['filterText', 'visible'],
  HTTP_TABLE: ['filterText', 'visible'],
  IMAGE: ['src', 'value', 'visible', 'opacity'],
  RECTANGLE: ['fill', 'stroke', 'fillLevel', 'fillLevelColor', 'visible'],
  ELLIPSE: ['fill', 'stroke', 'fillLevel', 'fillLevelColor', 'visible'],
  TRIANGLE: ['fill', 'stroke', 'fillLevel', 'fillLevelColor', 'visible'],
  LINE: ['stroke', 'strokeWidth', 'visible'],
  SCREEN_CONTAINER: ['page', 'visible'],
  NAV_MENU: ['visible'],
  VIDEO: ['src', 'visible'],
  REPEATER: ['items', 'visible'],
}

/**
 * Dynamic properties every widget has (read by the widget frame, see
 * `WidgetRenderer`): blinking, opacity, movement, rotation and size by tag value.
 */
export const DYNAMIC_PROPERTIES = ['blink', 'opacity', 'moveX', 'moveY', 'rotate', 'scale'] as const

/** `properties` plus the dynamic ones, `visible` kept last. */
export function withDynamicProperties(properties: readonly string[]): string[] {
  const own = properties.filter((property) => property !== 'visible')
  const extra = DYNAMIC_PROPERTIES.filter((property) => !own.includes(property))
  return [...own, ...extra, 'visible']
}

/**
 * Properties of `widget` that can be bound to a tag: the catalog `propertySchema.bindable`
 * list when set, else `BINDABLE_PROPERTIES` of its type. Bindings already saved on other
 * properties are kept and still resolved.
 */
export function bindablePropertiesOf(widget: DesignerWidget): string[] {
  return withDynamicProperties(ownBindableProperties(widget))
}

/** Tag-driven properties of a flexible pipe: flow on/off and direction, speed and colors. */
export const PIPE_BINDABLE = [
  'flowing',
  'flowValue',
  'flowReverse',
  'flowSpeed',
  'flowColor',
  'pipeColor',
  'visible',
] as const

/** Tag-driven properties of a dial gauge: the reading, its range and thresholds. */
export const DIAL_BINDABLE = [
  'value',
  'min',
  'max',
  'gaugeLow',
  'gaugeHigh',
  'gaugeNeedleColor',
  'gaugeUnitColor',
  'visible',
] as const

function ownBindableProperties(widget: DesignerWidget): string[] {
  if (widget.type.toUpperCase() === 'ICON' && widget.config.iconSet === 'pipe') return [...PIPE_BINDABLE]
  if (widget.type.toUpperCase() === 'ICON' && widget.config.iconSet === 'gauge') return [...DIAL_BINDABLE]
  const properties = iconBindableProperties(widget)
  // An animated SCADA symbol can run on a condition (see ScadaAnimationControls).
  if (widget.type.toUpperCase() === 'ICON' && widget.config.iconSet === 'scada' && !properties.includes('animActive'))
    return [...properties, 'animActive']
  return properties
}

function iconBindableProperties(widget: DesignerWidget): string[] {
  const properties = baseBindableProperties(widget)
  if (widget.type.toUpperCase() === 'ICON' && widget.config.iconStatusEnabled === true) {
    return withDynamicProperties(
      [...properties, 'state', 'running', 'open', 'alarm', 'value', 'flowing'].filter(
        (p, i, all) => all.indexOf(p) === i,
      ),
    )
  }
  if (widget.type.toUpperCase() === 'ICON' && typeof widget.config.iconLevelProperty === 'string') {
    return [...new Set([...properties, widget.config.iconLevelProperty, 'color'])]
  }
  if (widget.type.toUpperCase() === 'ICON' && widget.config.iconSet !== 'scada' && widget.config.iconSet !== 'svg') {
    // A line icon can carry a count bubble (e.g. active alarms on a bell).
    return properties.includes('badge')
      ? properties
      : [...properties.filter((p) => p !== 'visible'), 'badge', 'visible']
  }
  if (widget.type.toUpperCase() !== 'ICON' || widget.config.iconSet !== 'scada') return properties
  // A SCADA symbol is colored per zone; `color` stays only for a symbol without zones.
  const zones = scadaSymbolZones(widget.config.symbol)
  // A tank symbol also has a moving liquid level and a liquid color.
  const level = supportsScadaLevel(widget.config.symbol) ? [SCADA_LEVEL_KEY, SCADA_LEVEL_COLOR_KEY] : []
  if (zones.length === 0 && level.length === 0) return properties
  return [
    ...level.slice(0, 1),
    ...properties.filter((property) => property !== 'color' || zones.length === 0),
    ...zones.map((zone) => SCADA_ZONE_CONFIG_KEYS[zone]),
    ...level.slice(1),
  ].filter((property, index, all) => all.indexOf(property) === index)
}

function baseBindableProperties(widget: DesignerWidget): string[] {
  const schema = widget.definition?.propertySchema
  if (schema && typeof schema === 'object' && !Array.isArray(schema)) {
    const bindable = (schema as { bindable?: unknown }).bindable
    if (Array.isArray(bindable) && bindable.every((property) => typeof property === 'string')) {
      return [...new Set(bindable as string[])]
    }
  }
  return [...(BINDABLE_PROPERTIES[widget.type.toUpperCase()] ?? ['value', 'visible'])]
}

/** Drag payload of a tag dragged from the tag list onto the canvas. */
export interface TagDragPayload {
  tagIds: string[]
}

export function parseTagDragPayload(raw: string): TagDragPayload | null {
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object') return null
    const tagIds = (value as { tagIds?: unknown }).tagIds
    if (!Array.isArray(tagIds) || !tagIds.every((id) => typeof id === 'string') || tagIds.length === 0) return null
    return { tagIds: tagIds as string[] }
  } catch {
    return null
  }
}

/**
 * Bindings of `widget` after binding `tagId` to `property` (the widget's main
 * property when omitted). An existing binding of that property is retargeted,
 * keeping its mode and transform.
 */
export function bindTag(
  widget: DesignerWidget,
  tagId: string,
  property?: string,
  bindingType: WidgetBinding['bindingType'] = 'READ',
): WidgetBinding[] {
  const bindings = widget.bindings ?? []
  const target = property ?? defaultBindingPropertyOf(widget)
  const existing = bindings.find((binding) => binding.property === target)
  const next: WidgetBinding = {
    ...(existing ?? {}),
    widgetId: widget.id,
    property: target,
    tagId,
    bindingType: existing?.bindingType ?? bindingType,
    transform: existing?.transform ?? existing?.config ?? {},
    tag: undefined,
  }
  return existing ? bindings.map((binding) => (binding === existing ? next : binding)) : [...bindings, next]
}

export type WidgetOrder = 'position' | 'layer' | 'name'

/** Widgets in reading order (rows top to bottom, then left to right), layer order or by name. */
export function orderWidgets(widgets: readonly DesignerWidget[], order: WidgetOrder): DesignerWidget[] {
  const sorted = [...widgets]
  if (order === 'layer') return sorted.sort((left, right) => left.zIndex - right.zIndex)
  if (order === 'name')
    return sorted.sort((left, right) =>
      (left.name ?? '').localeCompare(right.name ?? '', undefined, { numeric: true, sensitivity: 'base' }),
    )
  // Widgets whose vertical centers are within half the smaller height form one row.
  return sorted.sort((left, right) => {
    const rowTolerance = Math.min(left.height, right.height) / 2
    const dy = left.y + left.height / 2 - (right.y + right.height / 2)
    if (Math.abs(dy) > rowTolerance) return dy
    return left.x - right.x
  })
}

/**
 * Pairs widgets with tags one to one, in the given orders. Extra widgets or
 * tags stay unpaired.
 */
export function pairWidgetsWithTags<T extends { id: string }>(
  widgets: readonly DesignerWidget[],
  tags: readonly T[],
): Array<{ widget: DesignerWidget; tag: T }> {
  const count = Math.min(widgets.length, tags.length)
  return Array.from({ length: count }, (_, index) => ({ widget: widgets[index], tag: tags[index] }))
}

/** Tags whose name or address matches `pattern`: plain text (contains) or `/regex/flags`. */
export function filterTagsByPattern<T extends { name: string; address?: string }>(
  tags: readonly T[],
  pattern: string,
): { tags: T[]; error: boolean } {
  const trimmed = pattern.trim()
  if (!trimmed) return { tags: [...tags], error: false }
  const regex = /^\/(.+)\/([gimsuy]*)$/.exec(trimmed)
  if (regex) {
    try {
      const expression = new RegExp(regex[1], regex[2].replace('g', ''))
      return {
        tags: tags.filter((tag) => expression.test(tag.name) || expression.test(tag.address ?? '')),
        error: false,
      }
    } catch {
      return { tags: [], error: true }
    }
  }
  const needle = trimmed.toLowerCase()
  return {
    tags: tags.filter(
      (tag) => tag.name.toLowerCase().includes(needle) || (tag.address ?? '').toLowerCase().includes(needle),
    ),
    error: false,
  }
}

/** Fields of a tag needed to build a widget for it. */
export type TagSummary = Pick<DesignerTag, 'id' | 'name'> & { dataType?: string | null; unit?: string | null }

/**
 * A value display bound to `tag`, for a tag dropped on empty canvas: a status
 * dot icon for booleans, a text otherwise (numbers as `{{value}} unit`).
 */
export function createWidgetFromTag(
  tag: TagSummary,
  screenId: string,
  at: { x: number; y: number },
  zIndex: number,
): WidgetCreateInput {
  const dataType = (tag.dataType ?? '').toUpperCase()
  const isBoolean = dataType.includes('BOOL')
  const isText = dataType.includes('STRING') || dataType.includes('TEXT')
  const size = isBoolean ? { width: 48, height: 48 } : { width: 200, height: 40 }
  const frame = {
    id: createWidgetId(),
    screenId,
    name: tag.name,
    x: Math.round(at.x - size.width / 2),
    y: Math.round(at.y - size.height / 2),
    ...size,
    zIndex,
    rotation: 0,
    visible: true,
  }
  if (isBoolean) {
    return {
      ...frame,
      type: 'ICON',
      config: {
        label: tag.name,
        iconSet: 'lucide',
        icon: 'circle-dot',
        iconStatusEnabled: true,
        iconStatusProperty: 'value',
        iconShowStatus: false,
        runningColor: '#22c55e',
        stoppedColor: '#475569',
        noDataColor: '#94a3b8',
      },
      bindings: [{ property: 'value', tagId: tag.id, bindingType: 'READ', transform: {} }],
    }
  }
  if (isText) {
    return {
      ...frame,
      type: 'TEXT',
      config: { text: tag.name, fontSize: 16 },
      bindings: [{ property: 'text', tagId: tag.id, bindingType: 'READ', transform: {} }],
    }
  }
  const alias = aliasForTag(createTextTemplate(''), tag)
  const unit = tag.unit?.trim() ? ` ${escapeTemplateText(tag.unit.trim())}` : ''
  return {
    ...frame,
    type: 'TEXT',
    config: {
      text: tag.name,
      fontSize: 16,
      textTemplate: createTextTemplate(`{{${alias}}}${unit}`, [{ alias, tagId: tag.id }]),
    },
    bindings: [],
  }
}
