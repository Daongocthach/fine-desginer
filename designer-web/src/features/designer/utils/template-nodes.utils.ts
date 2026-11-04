import { migrateRetiredEquipment } from '@/features/widgets/utils/retired-equipment.utils'
import type { TFunction } from 'i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import { DEFAULT_PALETTE } from '../constants/palette.constants'
import type { AutoLayoutConfig, LayoutItemConfig } from '../types/auto-layout.types'
import { localizeWidgetDefaults } from './palette.utils'

export interface TemplateNode {
  type: string
  name: string
  /** Position relative to the parent; children without it are staggered (auto layout orders them). */
  x?: number
  y?: number
  /** Own size; only used on `fixed` axes. */
  width?: number
  height?: number
  config?: WidgetConfig
  layout?: AutoLayoutConfig
  item?: LayoutItemConfig
  children?: TemplateNode[]
  /** Template-local name other nodes' actions point at (e.g. the popup a card opens). */
  ref?: string
  /** Click actions; `targetRef` is resolved to the id of the node with that `ref`. */
  actions?: TemplateNodeAction[]
  /** Tags this widget reads once the template is inserted with a tag prefix (see `TemplateSlot`). */
  slots?: TemplateNodeSlot[]
}

export interface TemplateNodeSlot {
  /** Tag name after the prefix; also the slot key, so widgets sharing a suffix share the tag. */
  suffix: string
  label: string
  /** Bound property; defaults to the type's default binding property. */
  property?: string
}

export interface TemplateNodeAction {
  event: string
  action: string
  targetRef?: string
  target?: string | null
  config?: WidgetConfig
}

export const TITLE_OFFSET = 56
export const FILL: LayoutItemConfig = { width: 'fill', height: 'fill' }
export const TRANSPARENT: WidgetConfig = { background: 'transparent', borderColor: 'transparent', radius: 0 }

export function defaultsOf(type: string, t: TFunction): WidgetConfig {
  const item = DEFAULT_PALETTE.find((entry) => entry.type === type)
  return structuredClone(localizeWidgetDefaults(type, item?.defaultConfig, t) ?? {})
}

export function widget(
  t: TFunction,
  type: string,
  name: string,
  options: Omit<TemplateNode, 'type' | 'name'> = {},
): TemplateNode {
  return migrateRetiredEquipment({ type, name, ...options, config: { ...defaultsOf(type, t), ...options.config } })
}

export function box(
  name: string,
  layout: AutoLayoutConfig,
  item: LayoutItemConfig,
  children: TemplateNode[],
  size: { width?: number; height?: number } = {},
): TemplateNode {
  return { type: 'GROUP', name, layout, item, children, config: { ...TRANSPARENT }, ...size }
}

export function card(
  name: string,
  title: string | undefined,
  layout: AutoLayoutConfig,
  item: LayoutItemConfig,
  children: TemplateNode[],
  size: { width?: number; height?: number } = {},
  bg = '#ffffff',
  border = '#dbe3ef',
): TemplateNode {
  const padding = typeof layout.padding === 'number' ? layout.padding : 16
  return {
    type: 'PANEL',
    name,
    ...size,
    config: {
      background: bg,
      borderColor: border,
      radius: 12,
      shadowSize: 'sm',
      ...(title ? { title } : {}),
    },
    layout: {
      ...layout,
      padding: { top: title ? TITLE_OFFSET : padding, right: padding, bottom: padding, left: padding },
    },
    item,
    children,
  }
}

export function text(
  name: string,
  value: string,
  options: {
    fontSize?: number
    color?: string
    align?: string
    item?: LayoutItemConfig
    width?: number
    height?: number
  } = {},
): TemplateNode {
  return {
    type: 'TEXT',
    name,
    width: options.width ?? 200,
    height: options.height ?? 32,
    item: options.item,
    config: {
      text: value,
      fontSize: options.fontSize ?? 16,
      color: options.color ?? '#0f172a',
      align: options.align ?? 'left',
    },
  }
}
