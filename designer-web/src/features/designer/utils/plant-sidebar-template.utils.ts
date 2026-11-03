import type { TFunction } from 'i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import type { LayoutTemplateTheme } from '../constants/layout-templates.constants'
import type { TemplateNode } from './template-nodes.utils'

/** Editable HMI widgets matching the supplied plant navigation reference. */
export function buildPlantSidebar(
  t: TFunction,
  size: { width: number; height: number },
  theme: LayoutTemplateTheme = 'dark',
): TemplateNode {
  const light = theme === 'light'
  const p = light
    ? {
        muted: '#526174',
        border: '#e2e8f0',
        active: '#eef2f6',
        text: '#172433',
        status: '#087f63',
        card: '#ffffff',
        button: '#f8fafc',
        buttonBorder: '#d5dde7',
        sidebar: '#ffffff',
        content: '#f8fafc',
        logo: '/images/finepro-automation-logo-light.png',
      }
    : {
        muted: '#8b9bad',
        border: '#15202b',
        active: '#182432',
        text: '#eef3f7',
        status: '#42c9a2',
        card: '#0d1620',
        button: '#131f2f',
        buttonBorder: '#20324a',
        sidebar: '#080f15',
        content: '#0b121b',
        logo: '/images/finepro-automation-logo-dark.png',
      }

  const k = (key: string) => t(`designer.templates.plantSidebar.${key}`)
  const width = Math.min(216, size.width)
  const node = (
    type: string,
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    config: WidgetConfig,
    children?: TemplateNode[],
  ): TemplateNode => ({ type, name, x, y, width: w, height: h, config, ...(children ? { children } : {}) })
  const panel = (name: string, x: number, y: number, w: number, h: number, background: string) =>
    node('PANEL', name, x, y, w, h, { background, borderColor: 'transparent', borderWidth: 0, radius: 0 })
  const label = (name: string, value: string, x: number, y: number, w: number, h: number, config: WidgetConfig = {}) =>
    node('TEXT', name, x, y, w, h, {
      text: value,
      fontSize: 13,
      color: p.muted,
      align: 'left',
      verticalAlign: 'middle',
      background: 'transparent',
      borderColor: 'transparent',
      ...config,
    })
  const icon = (name: string, value: string, x: number, y: number, s = 14) =>
    node('ICON', name, x, y, s, s, { iconSet: 'lucide', icon: value, color: p.muted, strokeWidth: 1.5 })

  const menu = [
    ['plant', 'layout-grid', 84, false],
    ['workshop8', 'factory', 126, false],
    ['battery', 'boxes', 164, true],
    ['workshop9', 'factory', 212, false],
    ['aluminium', 'boxes', 256, true],
    ['sandcore', 'boxes', 294, true],
    ['security', 'shield-check', 348, false],
  ] as const
  const children: TemplateNode[] = [
    node('IMAGE', 'Finepro logo', 24, 18, width - 48, 48, {
      src: p.logo,
      alt: 'Finepro Automation',
      objectFit: 'contain',
    }),
  ]
  for (const [key, glyph, y, nested] of menu) {
    const selected = key === 'workshop9'
    children.push(
      node('NAVIGATION_BUTTON', `Plant menu ${key}`, nested ? 30 : 10, y, width - (nested ? 44 : 24), 38, {
        text: k(key),
        icon: glyph,
        iconSize: nested ? 14 : 15,
        iconGap: 10,
        fontSize: nested ? 11 : 14,
        fontWeight: selected ? 600 : 400,
        contentAlign: 'start',
        active: selected,
        activeBackground: p.active,
        activeTextColor: p.text,
        activeGlow: false,
        background: 'transparent',
        textColor: p.muted,
        borderColor: 'transparent',
      }),
    )
    if (selected) children.push(panel('Selected menu accent', 10, y + 3, 3, 32, '#f58220'))
  }
  children.push(panel('Menu divider', 14, 404, width - 32, 1, p.border))

  // Keep the account card below the menu on short screens and near the bottom on larger screens.
  const footerY = Math.max(424, size.height - 174)
  if (footerY + 162 <= size.height) {
    const card = panel('Sample account and connections', 8, footerY, width - 18, 162, p.card)
    card.config = { ...card.config, borderColor: p.border, borderWidth: 1, radius: 6 }
    card.children = [
      icon('Account icon', 'shield-check', 12, 16, 10),
      label('Sample administrator', k('administrator'), 28, 8, 94, 28, { fontSize: 10, color: p.text, wrap: true }),
      label('Sample role', k('role'), 122, 12, 68, 20, { fontSize: 8, color: p.status, fontWeight: 600 }),
      node('BUTTON', 'Sign out placeholder', 8, 48, width - 34, 30, {
        text: k('signOut'),
        icon: 'log-out',
        showIcon: true,
        fontSize: 11,
        background: p.button,
        color: p.text,
        textColor: p.text,
        borderColor: p.buttonBorder,
        borderWidth: 1,
        radius: 5,
      }),
      icon('Database icon', 'database', 12, 96, 9),
      label('Database label', k('database'), 28, 88, 90, 22, { fontSize: 10 }),
      label('Sample database status', k('online'), 132, 88, 56, 22, { fontSize: 10, color: p.status, align: 'right' }),
      icon('Backend icon', 'activity', 12, 126, 9),
      label('Backend label', k('backend'), 28, 118, 90, 22, { fontSize: 10 }),
      label('Sample backend framework', k('framework'), 132, 118, 56, 22, {
        fontSize: 10,
        color: p.status,
        align: 'right',
      }),
    ]
    children.push(card)
  }
  const sidebar = panel('Plant navigation sidebar', 0, 0, width, size.height, p.sidebar)
  sidebar.children = [...children, panel('Sidebar divider', width - 1, 0, 1, size.height, p.border)]
  const root = panel(
    light ? 'Plant sidebar and light content' : 'Plant sidebar and black content',
    0,
    0,
    size.width,
    size.height,
    p.content,
  )
  root.children = [sidebar]
  return root
}
