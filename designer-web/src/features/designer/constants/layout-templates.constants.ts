import { PanelLeft, PanelRight, PanelTop, type LucideIcon } from 'lucide-react'

export const TEMPLATE_SYMBOL_PREFIX = 'template:'
export const LAYOUT_TEMPLATE_KEYS = ['leftSidebar', 'rightSidebar', 'appHeader'] as const
export type LayoutTemplateKey = (typeof LAYOUT_TEMPLATE_KEYS)[number]
export type LayoutTemplateTheme = 'light' | 'dark'
export interface LayoutTemplateMeta {
  key: LayoutTemplateKey
  icon: LucideIcon
  fullScreen: boolean
  size: { width: number; height: number }
}
export const LAYOUT_TEMPLATES: readonly LayoutTemplateMeta[] = [
  { key: 'leftSidebar', icon: PanelLeft, fullScreen: true, size: { width: 1280, height: 720 } },
  { key: 'rightSidebar', icon: PanelRight, fullScreen: true, size: { width: 1280, height: 720 } },
  { key: 'appHeader', icon: PanelTop, fullScreen: true, size: { width: 1280, height: 720 } },
]

/** Height of the app header template; its content is freely placed, so it does not depend on the width. */
export const APP_HEADER_HEIGHT = 88
/** Below this width the header uses two rows (title and clock move to the second one). */
export const APP_HEADER_NARROW_WIDTH = 760
export const APP_HEADER_ROW2_HEIGHT = 64
export const SIDEBAR_TEMPLATE_WIDTH = 208

export function layoutTemplateSize(key: LayoutTemplateKey, screen: { width: number; height: number }) {
  if (key !== 'appHeader') return screen
  const narrow = screen.width < APP_HEADER_NARROW_WIDTH
  return { width: screen.width, height: APP_HEADER_HEIGHT + (narrow ? APP_HEADER_ROW2_HEIGHT : 0) }
}
