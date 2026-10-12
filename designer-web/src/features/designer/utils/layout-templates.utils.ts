import type { TFunction } from 'i18next'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import {
  APP_HEADER_HEIGHT,
  APP_HEADER_NARROW_WIDTH,
  APP_HEADER_ROW2_HEIGHT,
  SIDEBAR_TEMPLATE_WIDTH,
  type LayoutTemplateKey,
  type LayoutTemplateTheme,
} from '../constants/layout-templates.constants'
import type { LayoutAnchorX, LayoutAnchorY, LayoutItemConfig } from '../types/auto-layout.types'
import { applyAutoLayout } from './auto-layout.utils'
import type { SymbolDefinition } from './symbol.utils'
import { FILL, type TemplateNode } from './template-nodes.utils'

/**
 * Composed exclusively from existing PANEL, TEXT, ICON, BUTTON, IMAGE and DATETIME widgets.
 * Content is freely placed (no auto layout) so every widget can be dragged and
 * resized on its own; `anchorX`/`anchorY` keep it attached to an edge when the
 * header follows the screen width or a sidebar follows the screen height.
 */
function buildShell(
  key: LayoutTemplateKey,
  t: TFunction,
  theme: LayoutTemplateTheme,
  size: { width: number; height: number },
): TemplateNode {
  const dark = theme === 'dark'
  const colors = dark
    ? { surface: '#112b45', text: '#e6edf5', muted: '#a9bed2', border: '#25435e' }
    : { surface: '#f8fafc', text: '#142e47', muted: '#526b80', border: '#d4e0eb' }
  const anchored = (anchorX: LayoutAnchorX, anchorY: LayoutAnchorY = 'center'): LayoutItemConfig => ({
    anchorX,
    anchorY,
  })

  if (key !== 'appHeader') {
    const entries = [
      ['house', 'navOverview'],
      ['settings', 'navEquipment'],
      ['chart-no-axes-combined', 'navTrends'],
      ['bell', 'navAlarms'],
      ['history', 'navHistory'],
      ['file-text', 'navReports'],
      ['settings-2', 'navSettings'],
    ]
    const menu = entries.map(([glyph, text], index): TemplateNode => ({
      type: 'BUTTON',
      name: text,
      x: 8,
      y: 8 + index * 62,
      width: SIDEBAR_TEMPLATE_WIDTH - 16,
      height: 56,
      item: anchored('stretch', 'top'),
      config: {
        text: t(`designer.templates.content.pumpTank.${text}`),
        icon: glyph,
        fontSize: 22,
        align: 'left',
        fontWeight: index === 0 ? 600 : 400,
        background: index === 0 ? '#2185ed' : colors.surface,
        textColor: index === 0 ? '#ffffff' : colors.text,
        borderColor: index === 0 ? '#51a7ff' : colors.surface,
        hoverBackground: dark ? '#244864' : '#e3edf7',
      },
    }))
    return {
      type: 'PANEL',
      name: 'Sidebar',
      item: FILL,
      config: { background: colors.surface, borderColor: colors.border, radius: 0 },
      children: menu,
    }
  }

  const narrow = size.width < APP_HEADER_NARROW_WIDTH
  const padding = 16
  const gap = 10
  const iconSize = 42
  const clockWidth = 135
  // Rows are centered on their own band; the second band only exists when narrow.
  const row1 = { top: 0, height: APP_HEADER_HEIGHT }
  const row2 = { top: APP_HEADER_HEIGHT - 12, height: APP_HEADER_ROW2_HEIGHT }
  const anchorY: LayoutAnchorY = narrow ? 'top' : 'center'
  const middle = (own: number, row = row1) => row.top + Math.round((row.height - own) / 2)
  const text = (
    name: string,
    value: string,
    rect: { x: number; y: number; width: number; height: number },
    config: Record<string, unknown>,
  ): TemplateNode => ({
    type: 'TEXT',
    name,
    ...rect,
    item: anchored('left', anchorY),
    config: { text: value, align: 'left', verticalAlign: 'middle', wrap: true, lineHeight: 1.2, ...config },
  })

  // Right cluster, laid out from the right edge: [clock |] alarms | account.
  let right = size.width - padding
  const place = (width: number) => {
    right -= width
    const x = right
    right -= gap
    return x
  }
  const accountX = place(iconSize)
  const divider2X = place(1)
  const alarmX = place(iconSize)
  const divider1X = place(1)
  const clockX = narrow ? size.width - padding - clockWidth : place(clockWidth)
  const clusterLeft = right + gap
  const divider = (name: string, x: number): TemplateNode => ({
    type: 'PANEL',
    name,
    x,
    y: middle(32),
    width: 1,
    height: 32,
    item: anchored('right', anchorY),
    config: { background: dark ? '#1e3852' : '#cbd5e1', borderColor: 'transparent', radius: 0 },
  })
  const roundIcon = (name: string, x: number, config: Record<string, unknown>): TemplateNode => ({
    type: 'ICON',
    name,
    x,
    y: middle(iconSize),
    width: iconSize,
    height: iconSize,
    item: anchored('right', anchorY),
    config: { iconSet: 'lucide', strokeWidth: 2, radius: 9999, ...config },
  })

  const logoWidth = Math.max(60, Math.min(170, clusterLeft - gap - padding))
  const titleRow = narrow ? row2 : row1
  const titleX = narrow ? padding : padding + logoWidth + 16
  const titleRight = clockX - gap
  const titleWidth = Math.max(1, Math.min(560, titleRight - titleX))
  const titleTop = middle(60, titleRow)
  const children: TemplateNode[] = [
    {
      type: 'IMAGE',
      name: 'FinePro Automation',
      x: padding,
      y: middle(54),
      width: logoWidth,
      height: 54,
      item: anchored('left', anchorY),
      config: {
        src: dark ? '/images/finepro-automation-logo-dark.png' : '/images/finepro-automation-logo-light.png',
        objectFit: 'contain',
      },
    },
    text(
      'Title',
      t('designer.templates.headerTitle'),
      { x: titleX, y: titleTop, width: titleWidth, height: 34 },
      {
        fontSize: narrow ? 22 : 26,
        fontWeight: 700,
        color: colors.text,
      },
    ),
    text(
      'Subtitle',
      t('designer.templates.headerSubtitle'),
      { x: titleX, y: titleTop + 36, width: titleWidth, height: 24 },
      { fontSize: narrow ? 14 : 16, color: colors.muted },
    ),
    {
      type: 'DATETIME',
      name: 'Clock',
      x: clockX,
      y: middle(44, titleRow),
      width: clockWidth,
      height: 44,
      item: anchored('right', anchorY),
      config: { layout: 'stacked', fontSize: 15, textColor: colors.text, dateColor: colors.muted },
    },
    divider('Divider 1', divider1X),
    roundIcon('Alarms', alarmX, {
      icon: 'bell',
      color: '#f87171',
      background: dark ? '#361b24' : '#fee2e2',
      borderColor: dark ? '#4d1e2e' : '#fca5a5',
      badgeDot: true,
      badgeColor: '#ef4444',
    }),
    divider('Divider 2', divider2X),
    roundIcon('Account', accountX, {
      icon: 'user',
      color: dark ? '#93c5fd' : '#2563eb',
      background: dark ? '#132c4a' : '#e0f2fe',
      borderColor: dark ? '#1e3f66' : '#bae6fd',
    }),
  ]
  return {
    type: 'PANEL',
    name: 'App header',
    item: { width: 'fill' },
    config: { background: colors.surface, borderColor: colors.border, radius: 0 },
    children,
  }
}

export function buildLayoutTemplate(
  key: LayoutTemplateKey,
  t: TFunction,
  size: { width: number; height: number },
  theme: LayoutTemplateTheme = 'light',
): SymbolDefinition {
  const root = buildShell(key, t, theme, size)
  root.config = { ...root.config, layoutTemplateKey: key }
  const isSidebar = key === 'leftSidebar' || key === 'rightSidebar'
  const rootWidth = isSidebar ? SIDEBAR_TEMPLATE_WIDTH : size.width
  const rootX = key === 'rightSidebar' ? Math.max(0, size.width - SIDEBAR_TEMPLATE_WIDTH) : 0
  const flat: Array<{ node: TemplateNode; id: string; parentId: string | null; x: number; y: number }> = []
  const visit = (node: TemplateNode, parentId: string | null, x: number, y: number) => {
    const id = `t${flat.length + 1}`
    flat.push({ node, id, parentId, x, y })
    // Explicit positions are relative to the parent; otherwise staggered start
    // positions give the reading order an auto layout uses for children.
    node.children?.forEach((child, index) => visit(child, id, x + (child.x ?? index * 10), y + (child.y ?? index * 10)))
  }
  visit(root, null, rootX, 0)

  const widgets = flat.map(({ node, id, parentId, x, y }, index) =>
    normalizeWidget({
      id,
      screenId: '',
      type: node.type,
      name: node.name,
      parentWidgetId: parentId,
      x,
      y,
      width: parentId ? (node.width ?? 120) : rootWidth,
      height: parentId ? (node.height ?? 80) : size.height,
      rotation: 0,
      zIndex: index,
      visible: true,
      config: {
        ...node.config,
        ...(node.layout ? { autoLayout: node.layout } : {}),
        ...(node.item ? { layoutItem: node.item } : {}),
      },
      bindings: [],
      actions: [],
    }),
  )
  const laidOut = applyAutoLayout(widgets, size)
  return {
    width: size.width,
    height: size.height,
    widgets: laidOut.map((item) => ({
      id: item.id,
      type: item.type,
      name: item.name,
      parentWidgetId: item.parentWidgetId,
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      rotation: 0,
      zIndex: item.zIndex,
      visible: true,
      config: item.config,
      bindings: [],
      actions: [],
    })),
  }
}
