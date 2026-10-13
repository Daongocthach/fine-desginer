import type { TFunction } from 'i18next'
import { Folder, Square, type LucideIcon } from 'lucide-react'
import type { DesignerWidget } from '@/features/widgets/types'
import { DEFAULT_PALETTE, EXTENDED_PALETTE_ITEMS } from '../constants/palette.constants'

const CONTAINER_TYPES = new Set(['PANEL', 'GROUP', 'FRAME', 'CONTAINER', 'POPUP'])

/** First palette icon of each widget type (the icon users picked the widget by). */
const ICON_BY_TYPE: ReadonlyMap<string, LucideIcon> = (() => {
  const map = new Map<string, LucideIcon>()
  for (const item of [...DEFAULT_PALETTE, ...EXTENDED_PALETTE_ITEMS]) {
    if (item.icon && !map.has(item.type)) map.set(item.type, item.icon)
  }
  return map
})()

/** Icon of a widget type, as shown in the widget palette. */
export function widgetTypeIcon(type: string): LucideIcon {
  const key = type.toUpperCase()
  if (key === 'GROUP' || key === 'FRAME' || key === 'CONTAINER') return Folder
  return ICON_BY_TYPE.get(key) ?? (CONTAINER_TYPES.has(key) ? Folder : Square)
}

/** Translated name of a widget type (falls back to the type code). */
export function widgetTypeLabel(t: TFunction, type: string): string {
  const key = type.toUpperCase()
  return t(`designer.palette.items.${key}`, { defaultValue: key })
}

/**
 * Whether a widget name is only a placeholder: empty, or the raw type code
 * that widgets created without a name receive (e.g. `BUTTON`).
 */
export function isPlaceholderWidgetName(name: string | undefined, type: string): boolean {
  const trimmed = name?.trim()
  return !trimmed || trimmed === type.toUpperCase()
}

/** Name shown for a widget: its own name, else the translated name of its type. */
export function widgetDisplayName(t: TFunction, widget: Pick<DesignerWidget, 'name' | 'type'>): string {
  if (isPlaceholderWidgetName(widget.name, widget.type)) return widgetTypeLabel(t, widget.type)
  const name = widget.name!.trim()
  // Older screens prefix names with the type code ("REALTIME_TREND  Trend"): show the readable part.
  const prefixed = name.match(/^[A-Z0-9_]{3,}\s+(.+)$/)
  return prefixed ? prefixed[1].trim() : name
}
