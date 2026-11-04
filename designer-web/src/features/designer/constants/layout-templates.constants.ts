import { LogIn, PanelsTopLeft, type LucideIcon } from 'lucide-react'

export const TEMPLATE_SYMBOL_PREFIX = 'template:'
/** Parts of the app frame; each is inserted as its own root widget so it can be deleted on its own. */
export const LAYOUT_TEMPLATE_PART_KEYS = ['appHeader', 'leftSidebar'] as const
export type LayoutTemplatePartKey = (typeof LAYOUT_TEMPLATE_PART_KEYS)[number]
/** `appShell` combines the header and the left menu in one template; `appShellLight` is its white (light mode) frame. */
export type LayoutTemplateKey =
  'appShell' | 'appShellLight' | 'plantSidebarDark' | 'plantSidebarLight' | 'signInForm' | LayoutTemplatePartKey
export type LayoutTemplateTheme = 'light' | 'dark'
/** Gallery group: the app frame (header and menus) and forms. */
export type LayoutTemplateGroup = 'frame' | 'form'
export const LAYOUT_TEMPLATE_GROUPS: readonly LayoutTemplateGroup[] = ['frame', 'form']
export interface LayoutTemplateMeta {
  key: LayoutTemplateKey
  icon: LucideIcon
  group: LayoutTemplateGroup
  /** Covers the whole screen and follows its size (else inserted as a block of `size`). */
  fullScreen: boolean
  size: { width: number; height: number }
}
export const LAYOUT_TEMPLATES: readonly LayoutTemplateMeta[] = [
  {
    key: 'plantSidebarDark',
    icon: PanelsTopLeft,
    group: 'frame',
    fullScreen: true,
    size: { width: 1680, height: 945 },
  },
  {
    key: 'plantSidebarLight',
    icon: PanelsTopLeft,
    group: 'frame',
    fullScreen: true,
    size: { width: 1680, height: 945 },
  },
  { key: 'appShell', icon: PanelsTopLeft, group: 'frame', fullScreen: true, size: { width: 1680, height: 945 } },
  { key: 'appShellLight', icon: PanelsTopLeft, group: 'frame', fullScreen: true, size: { width: 1680, height: 945 } },
  {
    key: 'signInForm',
    icon: LogIn,
    group: 'form',
    fullScreen: false,
    size: { width: 400, height: 310 },
  },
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
