import i18n from '@/i18n/config'
import { useThemeStore } from '@/providers/theme'
import type { DesignerWidget, WidgetCreateInput } from '@/features/widgets/types'
import { repeaterSettings } from '@/features/widgets/utils/repeater.utils'
import { createWidgetId } from '@/features/widgets/utils/widget-model.utils'
import { isContainerType } from './canvas-gesture.utils'
import { snapValue } from './precision.utils'

export interface WidgetDropPayload {
  type?: string
  label?: string
  name?: string
  defaultSize?: { width?: number; height?: number }
  defaultConfig?: Record<string, unknown>
  defaultVisible?: boolean
  symbolId?: string
}

/** Marquees smaller than this on both axes are treated as a tap. */
export const MARQUEE_TAP_SIZE = 3

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Only widgets fully enclosed by the marquee are hit. A drag that starts inside a
 * background widget can never enclose it, so dragging across items placed on top of
 * another widget selects just those items, not the widget underneath.
 */
export function marqueeHitIds(widgets: readonly DesignerWidget[], marquee: Rect): string[] {
  return widgets
    .filter(
      (widget) =>
        widget.visible !== false &&
        !widget.locked &&
        widget.x >= marquee.x &&
        widget.y >= marquee.y &&
        widget.x + widget.width <= marquee.x + marquee.width &&
        widget.y + widget.height <= marquee.y + marquee.height,
    )
    .map((widget) => widget.id)
}

export interface PalettePlacementContext {
  screen: { width: number; height: number }
  widgets: readonly DesignerWidget[]
  snapToGrid: boolean
  gridSize: number
}

/**
 * Geometry and parent of a palette widget dropped with its center at canvas
 * point (centerX, centerY): kept on screen, snapped, and placed inside the
 * topmost container that encloses it or its center.
 */
export function placePaletteWidget(
  payload: WidgetDropPayload & { type: string },
  centerX: number,
  centerY: number,
  { screen, widgets, snapToGrid, gridSize }: PalettePlacementContext,
): Rect & { parent: DesignerWidget | undefined } {
  const width = payload.defaultSize?.width ?? 120
  const height = payload.defaultSize?.height ?? 80
  const rawX = Math.max(0, Math.min(screen.width - width, centerX - width / 2))
  const rawY = Math.max(0, Math.min(screen.height - height, centerY - height / 2))

  const x = snapValue(rawX, snapToGrid, gridSize)
  const y = snapValue(rawY, snapToGrid, gridSize)
  const cx = x + width / 2
  const cy = y + height / 2
  const parent = [...widgets]
    .reverse()
    .find(
      (widget) =>
        isContainerType(widget.type) &&
        ((x >= widget.x &&
          y >= widget.y &&
          x + width <= widget.x + widget.width &&
          y + height <= widget.y + widget.height) ||
          (cx >= widget.x && cx <= widget.x + widget.width && cy >= widget.y && cy <= widget.y + widget.height)),
    )
  return { x, y, width, height, parent }
}

/** Topmost visible non-container widget under canvas point (x, y): where a dropped tag is bound. */
export function tagDropTarget(widgets: readonly DesignerWidget[], x: number, y: number) {
  return [...widgets]
    .filter((widget) => widget.visible !== false && !isContainerType(widget.type))
    .sort((left, right) => right.zIndex - left.zIndex)
    .find((widget) => x >= widget.x && x <= widget.x + widget.width && y >= widget.y && y <= widget.y + widget.height)
}

/**
 * The item template of a REPEATER dropped on the canvas: one TEXT widget that
 * fills the repeater's item cell with its text centred. It is parented to the
 * repeater, so it is selected and configured like any text widget.
 */
export function repeaterTemplateText(repeater: WidgetCreateInput & { id: string }, zIndex: number): WidgetCreateInput {
  const { itemWidth, itemHeight } = repeaterSettings(repeater.config ?? {}, {
    width: repeater.width ?? 360,
    height: repeater.height ?? 240,
  })
  return {
    id: createWidgetId(),
    screenId: repeater.screenId,
    type: 'TEXT',
    name: 'Text',
    parentWidgetId: repeater.id,
    x: repeater.x,
    y: repeater.y,
    width: itemWidth,
    height: itemHeight,
    zIndex,
    rotation: 0,
    visible: true,
    config: { text: '{{value}}', fontSize: 16, align: 'center', verticalAlign: 'middle' },
  }
}

export function defaultConfig(type: string): Record<string, unknown> {
  switch (type.toUpperCase()) {
    case 'TEXT':
      return { text: i18n.t('widgets.defaults.TEXT.text'), fontSize: 16, align: 'left', verticalAlign: 'middle' }
    case 'BUTTON':
      return { text: i18n.t('widgets.defaults.BUTTON.text'), variant: 'primary' }
    case 'RECTANGLE':
    case 'ELLIPSE':
    case 'CIRCLE':
      return { fill: '#ffffff', stroke: '#dbe3ef' }
    case 'ICON': {
      const theme = useThemeStore.getState().theme
      const isDark =
        theme === 'dark' ||
        (theme === 'system' &&
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches)
      return { icon: 'activity', color: isDark ? '#f8fafc' : '#0f172a', background: 'transparent' }
    }
    default:
      return {}
  }
}
