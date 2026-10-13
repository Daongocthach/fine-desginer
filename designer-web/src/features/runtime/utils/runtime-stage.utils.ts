import type { DesignerWidget } from '@/features/widgets/types'

/**
 * How a screen fills the browser window at runtime (and in preview):
 * - `fit`: whole screen visible, aspect ratio kept, centered (default).
 * - `fitWidth`: screen width = window width, vertical scroll when taller.
 * - `stretch`: fills the window, aspect ratio not kept (wall displays).
 * - `none`: design pixels, scrollbars when the window is smaller.
 */
export type ScreenScaleMode = 'fit' | 'fitWidth' | 'stretch' | 'none'

export const SCREEN_SCALE_MODES: readonly ScreenScaleMode[] = ['fit', 'fitWidth', 'stretch', 'none']
export const DEFAULT_SCREEN_SCALE_MODE: ScreenScaleMode = 'fit'

export function isScreenScaleMode(value: unknown): value is ScreenScaleMode {
  return typeof value === 'string' && (SCREEN_SCALE_MODES as readonly string[]).includes(value)
}

/** Mode from the URL override (`?scale=`), else the screen setting, else `fit`. */
export function resolveScaleMode(override: unknown, configured: unknown): ScreenScaleMode {
  if (isScreenScaleMode(override)) return override
  if (isScreenScaleMode(configured)) return configured
  return DEFAULT_SCREEN_SCALE_MODE
}

/** Horizontal and vertical scale of a `screen`-sized stage shown in a `view`-sized area. */
export function stageScale(
  mode: ScreenScaleMode,
  view: { width: number; height: number },
  screen: { width: number; height: number },
): { x: number; y: number } {
  if (mode === 'none' || view.width <= 0 || view.height <= 0 || screen.width <= 0 || screen.height <= 0)
    return { x: 1, y: 1 }
  const x = view.width / screen.width
  const y = view.height / screen.height
  if (mode === 'stretch') return { x, y }
  if (mode === 'fitWidth') return { x, y: x }
  const uniform = Math.min(x, y)
  return { x: uniform, y: uniform }
}

/**
 * Master (frame) screen: a screen may use another screen as its frame
 * (header, menu, alarm bar). Its widgets are drawn below the screen's own
 * widgets, at the same coordinates. Only one level: the master's own master
 * is ignored.
 */
export function masterScreenIdOf(config: unknown, screenId?: string): string | undefined {
  if (!config || typeof config !== 'object') return undefined
  const id = (config as { masterScreenId?: unknown }).masterScreenId
  return typeof id === 'string' && id.trim() && id !== screenId ? id : undefined
}

/**
 * Widgets of a screen drawn over its master's widgets: the screen's widgets
 * are lifted above the highest master widget, so the frame never covers
 * content. Returns the screen widgets unchanged without a master.
 */
export function composeMasterWidgets(
  screenWidgets: DesignerWidget[],
  masterWidgets: readonly DesignerWidget[] | undefined,
): DesignerWidget[] {
  if (!masterWidgets?.length) return screenWidgets
  const own = new Set(screenWidgets.map((widget) => widget.id))
  const frame = masterWidgets.filter((widget) => !own.has(widget.id))
  if (!frame.length) return screenWidgets
  const lift = Math.max(0, ...frame.map((widget) => (Number.isFinite(widget.zIndex) ? widget.zIndex : 0))) + 1
  return [...frame, ...screenWidgets.map((widget) => ({ ...widget, zIndex: (widget.zIndex ?? 0) + lift }))]
}
