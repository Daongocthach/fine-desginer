import type { DesignerWidget } from '../types'
import { boundTagIds } from './binding-values.utils'
import { popupTagMapOf, remapTagIds, type PopupTagMap } from './popup-params.utils'

/**
 * SCREEN_CONTAINER: embeds another screen of the project. The shown screen
 * follows a page value (bound tag or variable, else `config.page`). See
 * docs/screen-container.md.
 */
export const SCREEN_CONTAINER_TYPE = 'SCREEN_CONTAINER'
export const MAX_SCREEN_CONTAINER_PAGES = 50
/** Screens nested inside each other, not counting the screen that holds the container. */
export const MAX_SCREEN_CONTAINER_DEPTH = 3

export type ScreenContainerFit = 'none' | 'contain' | 'stretch'

export interface ScreenContainerPage {
  /** Matched against the page value after normalization (see selectScreenContainerPage). */
  value: string
  screenId: string
  label?: string
  /** Tag id used inside the embedded screen → tag id shown instead. */
  tagMap?: PopupTagMap
}

export interface ScreenContainerConfig {
  pages: ScreenContainerPage[]
  /** Screen shown when no page matches; empty leaves the frame blank. */
  defaultScreenId?: string
  /** Static page value: used when the page property is not bound, and for the design preview. */
  page?: string
  fit: ScreenContainerFit
  background?: string
  borderColor?: string
  borderWidth?: number
  radius?: number
}

export interface ScreenContainerTarget {
  screenId: string
  tagMap?: PopupTagMap
}

const FITS: readonly ScreenContainerFit[] = ['none', 'contain', 'stretch']

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

/** One page entry, or undefined when it is malformed. */
function pageOf(raw: unknown): ScreenContainerPage | undefined {
  if (!isRecord(raw)) return undefined
  const value = nonEmptyString(raw.value)
  const screenId = nonEmptyString(raw.screenId)
  if (!value || !screenId) return undefined
  const page: ScreenContainerPage = { value, screenId }
  const label = nonEmptyString(raw.label)
  if (label) page.label = label
  const tagMap = popupTagMapOf({ tagMap: raw.tagMap })
  if (tagMap) page.tagMap = tagMap
  return page
}

/**
 * Safe read of a container's config: malformed pages are dropped, the first
 * page of a duplicate value wins, at most MAX_SCREEN_CONTAINER_PAGES are kept.
 */
export function screenContainerConfigOf(config: unknown): ScreenContainerConfig {
  const source = isRecord(config) ? config : {}
  const pages: ScreenContainerPage[] = []
  const seen = new Set<string>()
  if (Array.isArray(source.pages)) {
    for (const raw of source.pages) {
      if (pages.length >= MAX_SCREEN_CONTAINER_PAGES) break
      const page = pageOf(raw)
      if (!page) continue
      const key = page.value.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      pages.push(page)
    }
  }
  const fit = FITS.find((item) => item === source.fit) ?? 'contain'
  const result: ScreenContainerConfig = { pages, fit }
  const defaultScreenId = nonEmptyString(source.defaultScreenId)
  if (defaultScreenId) result.defaultScreenId = defaultScreenId
  const page = nonEmptyString(source.page)
  if (page) result.page = page
  if (typeof source.background === 'string') result.background = source.background
  if (typeof source.borderColor === 'string') result.borderColor = source.borderColor
  if (typeof source.borderWidth === 'number' && Number.isFinite(source.borderWidth))
    result.borderWidth = source.borderWidth
  if (typeof source.radius === 'number' && Number.isFinite(source.radius)) result.radius = source.radius
  return result
}

/** Canonical text of a raw page value, or undefined when it cannot select a page. */
function rawPageKey(raw: unknown): { text: string; numeric: boolean } | undefined {
  if (typeof raw === 'boolean') return { text: raw ? 'true' : 'false', numeric: true }
  if (typeof raw === 'number') return Number.isFinite(raw) ? { text: String(raw), numeric: true } : undefined
  if (typeof raw === 'string') return { text: raw.trim(), numeric: false }
  return undefined
}

/**
 * Page value of a page for matching. `true`/`false` and `1`/`0` are the same
 * choice, but only when the raw value is a boolean or a number (a text "1" is
 * not a boolean).
 */
function sameChoice(pageValue: string, key: { text: string; numeric: boolean }): boolean {
  const left = pageValue.toLowerCase()
  const right = key.text.toLowerCase()
  if (left === right) return true
  if (!key.numeric) return false
  const alias: Record<string, string> = { true: '1', false: '0', '1': 'true', '0': 'false' }
  return alias[left] === right
}

/**
 * Screen shown for a page value: the first page whose value matches (case
 * insensitive), else `defaultScreenId`, else null. `rawValue` is the bound
 * page value; null/undefined falls back to `config.page`.
 */
export function selectScreenContainerPage(
  config: ScreenContainerConfig,
  rawValue: unknown,
): ScreenContainerTarget | null {
  const key = rawPageKey(rawValue ?? config.page)
  if (key && key.text !== '') {
    const matched = config.pages.find((page) => sameChoice(page.value, key))
    if (matched)
      return matched.tagMap ? { screenId: matched.screenId, tagMap: matched.tagMap } : { screenId: matched.screenId }
  }
  return config.defaultScreenId ? { screenId: config.defaultScreenId } : null
}

/**
 * Scale and offset of a screen inside its frame: `none` keeps the design size
 * (cut at the frame edge), `contain` keeps the aspect ratio and centers it,
 * `stretch` fills the frame.
 */
export function fitScreen(
  fit: ScreenContainerFit,
  frame: { width: number; height: number },
  screen: { width: number; height: number },
): { scale: { x: number; y: number }; offset: { x: number; y: number } } {
  const x = screen.width > 0 ? frame.width / screen.width : 1
  const y = screen.height > 0 ? frame.height / screen.height : 1
  if (fit === 'none') return { scale: { x: 1, y: 1 }, offset: { x: 0, y: 0 } }
  if (fit === 'stretch') return { scale: { x, y }, offset: { x: 0, y: 0 } }
  const uniform = Math.min(x, y)
  return {
    scale: { x: uniform, y: uniform },
    offset: {
      x: (frame.width - screen.width * uniform) / 2,
      y: (frame.height - screen.height * uniform) / 2,
    },
  }
}

export function isScreenContainer(widget: Pick<DesignerWidget, 'type'>): boolean {
  return typeof widget.type === 'string' && widget.type.toUpperCase() === SCREEN_CONTAINER_TYPE
}

/** Every screen a container can show: all pages and the default. */
export function screenContainerTargets(widget: Pick<DesignerWidget, 'config'>): ScreenContainerTarget[] {
  const config = screenContainerConfigOf(widget.config)
  const targets: ScreenContainerTarget[] = config.pages.map((page) =>
    page.tagMap ? { screenId: page.screenId, tagMap: page.tagMap } : { screenId: page.screenId },
  )
  if (config.defaultScreenId) targets.push({ screenId: config.defaultScreenId })
  return targets
}

/** Screen ids the containers of `widgets` refer to (direct, not nested). */
export function screenContainerTargetIds(widgets: readonly DesignerWidget[]): string[] {
  const ids = new Set<string>()
  for (const widget of widgets) {
    if (!isScreenContainer(widget)) continue
    for (const target of screenContainerTargets(widget)) ids.add(target.screenId)
  }
  return [...ids]
}

/**
 * Tag ids that every page (and the default) of every container in `widgets`
 * can read, including the containers of the embedded screens, recursively up
 * to MAX_SCREEN_CONTAINER_DEPTH. Pages that would repeat a screen already on
 * the embedding path are skipped. `screenId` is the screen holding `widgets`.
 */
export function screenContainerTagIds(
  widgets: readonly DesignerWidget[],
  getScreenWidgets: (screenId: string) => DesignerWidget[] | undefined,
  options: { screenId?: string; path?: readonly string[] } = {},
): string[] {
  const tagIds = new Set<string>()
  const chain = [...(options.path ?? []), ...(options.screenId ? [options.screenId] : [])]
  collectTagIds(widgets, chain, getScreenWidgets, tagIds)
  return [...tagIds].sort()
}

function collectTagIds(
  widgets: readonly DesignerWidget[],
  chain: readonly string[],
  getScreenWidgets: (screenId: string) => DesignerWidget[] | undefined,
  tagIds: Set<string>,
): void {
  if (chain.length > MAX_SCREEN_CONTAINER_DEPTH) return
  for (const widget of widgets) {
    if (!isScreenContainer(widget)) continue
    for (const target of screenContainerTargets(widget)) {
      if (chain.includes(target.screenId)) continue
      const embedded = getScreenWidgets(target.screenId)
      if (!embedded) continue
      const shown = remapTagIds(embedded, target.tagMap)
      for (const tagId of boundTagIds(shown)) tagIds.add(tagId)
      collectTagIds(shown, [...chain, target.screenId], getScreenWidgets, tagIds)
    }
  }
}
