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

export function layoutTemplateSize(key: LayoutTemplateKey, screen: { width: number; height: number }) {
  if (key !== 'appHeader') return screen
  const available = Math.max(1, screen.width - 32)
  const widths = [150, 250, 138, 138, 138, 110, 180, 130]
  let rows = 1
  let used = 0
  for (const width of widths) {
    if (used && used + 12 + width > available) {
      rows++
      used = 0
    }
    used += (used ? 12 : 0) + width
  }
  return { width: screen.width, height: rows * 56 + (rows - 1) * 12 + 32 }
}
