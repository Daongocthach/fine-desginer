import { PanelLeft, PanelRight, PanelTop, type LucideIcon } from 'lucide-react'

export const TEMPLATE_SYMBOL_PREFIX = 'template:'
export const LAYOUT_TEMPLATE_KEYS = ['appHeader', 'leftSidebar', 'rightSidebar'] as const
export type LayoutTemplateKey = (typeof LAYOUT_TEMPLATE_KEYS)[number]
export type LayoutTemplateTheme = 'light' | 'dark'
/** Gallery group: the app frame (header and menus). */
export type LayoutTemplateGroup = 'frame'
export const LAYOUT_TEMPLATE_GROUPS: readonly LayoutTemplateGroup[] = ['frame']
export interface LayoutTemplateMeta {
  key: LayoutTemplateKey
  icon: LucideIcon
  group: LayoutTemplateGroup
  /** Covers the whole screen and follows its size (else inserted as a block of `size`). */
  fullScreen: boolean
  size: { width: number; height: number }
}
export const LAYOUT_TEMPLATES: readonly LayoutTemplateMeta[] = [
  { key: 'appHeader', icon: PanelTop, group: 'frame', fullScreen: true, size: { width: 1680, height: 76 } },
  { key: 'leftSidebar', icon: PanelLeft, group: 'frame', fullScreen: true, size: { width: 1680, height: 945 } },
  { key: 'rightSidebar', icon: PanelRight, group: 'frame', fullScreen: true, size: { width: 1680, height: 945 } },
]

/** Height of the app header template; its content is freely placed, so it does not depend on the width. */
export const APP_HEADER_HEIGHT = 76
export const SIDEBAR_TEMPLATE_WIDTH = 188

export function layoutTemplateSize(key: LayoutTemplateKey, screen: { width: number; height: number }) {
  const meta = LAYOUT_TEMPLATES.find((template) => template.key === key)
  if (key === 'appHeader') return { width: screen.width, height: APP_HEADER_HEIGHT }
  if (!meta || meta.fullScreen) return { width: screen.width, height: screen.height }
  // Sections are drawn for their own size and shrink to fit a smaller screen.
  return { width: Math.min(meta.size.width, screen.width), height: Math.min(meta.size.height, screen.height) }
}
