import type { TFunction } from 'i18next'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import type { LayoutTemplateKey, LayoutTemplateTheme } from '../constants/layout-templates.constants'
import { applyAutoLayout } from './auto-layout.utils'
import type { SymbolDefinition } from './symbol.utils'
import { box, FILL, type TemplateNode } from './template-nodes.utils'

/** Composed exclusively from existing PANEL, GROUP, TEXT, ICON, BUTTON, IMAGE and DATETIME widgets. */
function buildShell(key: LayoutTemplateKey, t: TFunction, theme: LayoutTemplateTheme): TemplateNode {
  const dark = theme === 'dark'
  const colors = dark
    ? { surface: '#112b45', text: '#e6edf5', muted: '#a9bed2', border: '#25435e' }
    : { surface: '#f8fafc', text: '#142e47', muted: '#526b80', border: '#d4e0eb' }
  const label = (name: string, value: string, fontSize = 14, color = colors.text): TemplateNode => ({
    type: 'TEXT',
    name,
    item: FILL,
    config: { text: value, fontSize, color, align: 'left', verticalAlign: 'middle', wrap: true, lineHeight: 1.3 },
  })
  const icon = (name: string, color: string, size = 24): TemplateNode => ({
    type: 'ICON',
    name,
    width: size,
    height: size,
    config: { iconSet: 'lucide', icon: name, color, strokeWidth: 1.8 },
  })
  const surface = (node: TemplateNode): TemplateNode => ({
    ...node,
    type: 'PANEL',
    config: { background: colors.surface, borderColor: colors.border, radius: key === 'appHeader' ? 12 : 0 },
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
      height: 56,
      item: { width: 'fill', height: 'fill', maxHeight: 64 },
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
    const sidebar = surface(
      box('Sidebar', { mode: 'flex', direction: 'column', gap: 6, padding: 8 }, FILL, [
        ...menu,
        box('Spacer', { mode: 'flex' }, { ...FILL, grow: 4 }, []),
      ]),
    )
    return sidebar
  }
  const brand = box(
    'Brand',
    { mode: 'flex', direction: 'row', align: 'center', gap: 12 },
    { ...FILL, minWidth: 200, grow: 0 },
    [
      {
        type: 'IMAGE',
        name: 'FinePro Automation',
        width: 170,
        height: 54,
        config: {
          src: dark
            ? '/images/finepro-automation-logo-dark.png'
            : '/images/finepro-automation-logo-light.png',
          objectFit: 'contain',
        },
      },
    ],
  )
  const title = box(
    'System title',
    { mode: 'flex', direction: 'column', gap: 3 },
    { ...FILL, minWidth: 280, grow: 1 },
    [
      {
        ...label('Title', t('designer.templates.headerTitle'), 28),
        item: { ...FILL, grow: 1.2 },
        config: { ...label('Title', t('designer.templates.headerTitle'), 28).config, fontWeight: 700 },
      },
      {
        ...label('Subtitle', t('designer.templates.headerSubtitle'), 19, colors.muted),
        item: { ...FILL, grow: 0.8 },
      },
    ],
  )
  const clock: TemplateNode = {
    type: 'DATETIME',
    name: 'Clock',
    width: 135,
    height: 44,
    item: { width: 'fixed', height: 'fixed' },
    config: {
      layout: 'stacked',
      fontSize: 15,
      textColor: colors.text,
      dateColor: colors.muted,
      iconColor: '#38bdf8',
      iconBackground: dark ? '#133863' : '#e0f2fe',
    },
  }
  const divider = (name: string): TemplateNode => ({
    type: 'PANEL',
    name,
    width: 1,
    height: 32,
    item: { width: 'fixed', height: 'fixed' },
    config: {
      background: dark ? '#1e3852' : '#cbd5e1',
      borderColor: 'transparent',
      radius: 0,
    },
  })
  const alarm: TemplateNode = {
    type: 'ICON',
    name: 'Alarms',
    width: 42,
    height: 42,
    item: { width: 'fixed', height: 'fixed' },
    config: {
      iconSet: 'lucide',
      icon: 'bell',
      color: '#f87171',
      strokeWidth: 2,
      radius: 9999,
      background: dark ? '#361b24' : '#fee2e2',
      borderColor: dark ? '#4d1e2e' : '#fca5a5',
      badgeDot: true,
      badgeColor: '#ef4444',
    },
  }
  const account: TemplateNode = {
    type: 'ICON',
    name: 'Account',
    width: 42,
    height: 42,
    item: { width: 'fixed', height: 'fixed' },
    config: {
      iconSet: 'lucide',
      icon: 'user',
      color: dark ? '#93c5fd' : '#2563eb',
      strokeWidth: 2,
      radius: 9999,
      background: dark ? '#132c4a' : '#e0f2fe',
      borderColor: dark ? '#1e3f66' : '#bae6fd',
    },
  }
  const headerRight = box(
    'Header right',
    { mode: 'flex', direction: 'row', align: 'center', gap: 10 },
    { ...FILL, minWidth: 270, grow: 0 },
    [clock, divider('Divider 1'), alarm, divider('Divider 2'), account],
    { height: 48 },
  )
  // Fill-height rows wrap at narrow widths; no pixel-sized text containers.
  return surface(
    box('App header', { mode: 'flex', direction: 'row', align: 'center', wrap: true, gap: 12, padding: 16 }, { width: 'fill' }, [
      brand,
      title,
      headerRight,
    ]),
  )
}

export function buildLayoutTemplate(
  key: LayoutTemplateKey,
  t: TFunction,
  size: { width: number; height: number },
  theme: LayoutTemplateTheme = 'light',
): SymbolDefinition {
  const root = buildShell(key, t, theme)
  root.config = { ...root.config, layoutTemplateKey: key }
  const isSidebar = key === 'leftSidebar' || key === 'rightSidebar'
  const rootWidth = isSidebar ? 208 : size.width
  const rootX = key === 'rightSidebar' ? Math.max(0, size.width - 208) : 0
  const flat: Array<{ node: TemplateNode; id: string; parentId: string | null; x: number; y: number }> = []
  const visit = (node: TemplateNode, parentId: string | null, x: number, y: number) => {
    const id = `t${flat.length + 1}`
    flat.push({ node, id, parentId, x, y })
    // Staggered start positions give the reading order the layout uses for children.
    node.children?.forEach((child, index) => visit(child, id, x + index * 10, y + index * 10))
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
