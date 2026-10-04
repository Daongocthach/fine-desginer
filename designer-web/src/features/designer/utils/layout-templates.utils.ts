import type { TFunction } from 'i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import { normalizeWidget } from '@/features/widgets/utils/widget-model.utils'
import { DEFAULT_PALETTE, EXTENDED_PALETTE_ITEMS } from '../constants/palette.constants'
import type { LayoutTemplateKey } from '../constants/layout-templates.constants'
import type { AutoLayoutConfig, LayoutItemConfig } from '../types/auto-layout.types'
import { applyAutoLayout } from './auto-layout.utils'
import { localizeWidgetDefaults } from './palette.utils'
import type { SymbolDefinition } from './symbol.utils'

/**
 * Built-in layout templates: pure UI skeletons (containers, headings and
 * placeholder widgets, no tag bindings or actions). Every container uses auto
 * layout, so a template re-arranges itself when it, a parent or the screen is
 * resized. Texts are translated when the template is built.
 */

/** One widget of a template tree. Children are listed in layout order. */
interface TemplateNode {
  type: string
  name: string
  /** Own size; only used on `fixed` axes. */
  width?: number
  height?: number
  config?: WidgetConfig
  layout?: AutoLayoutConfig
  item?: LayoutItemConfig
  children?: TemplateNode[]
}

const COLORS = {
  page: '#f1f5f9',
  card: '#ffffff',
  border: '#dbe3ef',
  header: '#0f172a',
  headerText: '#ffffff',
  status: '#e2e8f0',
  muted: '#475569',
  text: '#0f172a',
} as const

/** Panel title bar height + spacing, used as top padding of titled panels. */
const TITLE_OFFSET = 56

const FILL: LayoutItemConfig = { width: 'fill', height: 'fill' }

const TRANSPARENT: WidgetConfig = { background: 'transparent', borderColor: 'transparent', radius: 0, shadow: false }

function defaultsOf(type: string, t: TFunction): WidgetConfig {
  const item =
    DEFAULT_PALETTE.find((entry) => entry.type === type) ?? EXTENDED_PALETTE_ITEMS.find((entry) => entry.type === type)
  return structuredClone(localizeWidgetDefaults(type, item?.defaultConfig, t) ?? {})
}

/** Widget with its palette defaults (translated), overridden by `config`. */
function widget(
  t: TFunction,
  type: string,
  name: string,
  options: Omit<TemplateNode, 'type' | 'name'> = {},
): TemplateNode {
  return { type, name, ...options, config: { ...defaultsOf(type, t), ...options.config } }
}

/** Invisible container that only arranges its children. */
function box(
  name: string,
  layout: AutoLayoutConfig,
  item: LayoutItemConfig,
  children: TemplateNode[],
  size: { width?: number; height?: number } = {},
): TemplateNode {
  return { type: 'GROUP', name, layout, item, children, config: { ...TRANSPARENT }, ...size }
}

/** White card with an optional title bar. */
function card(
  name: string,
  title: string | undefined,
  layout: AutoLayoutConfig,
  item: LayoutItemConfig,
  children: TemplateNode[],
  size: { width?: number; height?: number } = {},
): TemplateNode {
  const padding = typeof layout.padding === 'number' ? layout.padding : 16
  return {
    type: 'PANEL',
    name,
    ...size,
    config: {
      background: COLORS.card,
      borderColor: COLORS.border,
      radius: 12,
      shadow: true,
      ...(title ? { title } : {}),
    },
    layout: {
      ...layout,
      padding: { top: title ? TITLE_OFFSET : padding, right: padding, bottom: padding, left: padding },
    },
    item,
    children,
  }
}

function text(
  name: string,
  value: string,
  options: {
    fontSize?: number
    color?: string
    align?: string
    item?: LayoutItemConfig
    width?: number
    height?: number
  } = {},
): TemplateNode {
  return {
    type: 'TEXT',
    name,
    width: options.width ?? 200,
    height: options.height ?? 32,
    item: options.item,
    config: {
      text: value,
      fontSize: options.fontSize ?? 16,
      color: options.color ?? COLORS.text,
      align: options.align ?? 'left',
    },
  }
}

/** Full-screen root: header, body and status bar stacked, stretched over the screen. */
function page(t: TFunction, body: TemplateNode, title: string): TemplateNode {
  return {
    type: 'PANEL',
    name: 'Page',
    config: { background: COLORS.page, borderColor: COLORS.page, radius: 0, shadow: false },
    layout: { mode: 'flex', direction: 'column', gap: 0 },
    item: FILL,
    children: [headerBar(t, title), body, statusBar(t)],
  }
}

function headerBar(t: TFunction, title: string): TemplateNode {
  return {
    type: 'PANEL',
    name: 'Header',
    height: 64,
    config: { background: COLORS.header, borderColor: COLORS.header, radius: 0, shadow: false },
    layout: { mode: 'flex', direction: 'row', align: 'center', gap: 16, padding: { left: 24, right: 24 } },
    item: { width: 'fill' },
    children: [
      text('Title', title, { fontSize: 22, color: COLORS.headerText, item: { width: 'fill' }, height: 40 }),
      widget(t, 'DATETIME', 'Clock', {
        width: 240,
        height: 40,
        config: { textColor: COLORS.headerText, iconColor: '#94a3b8' },
      }),
      widget(t, 'LANGUAGE_SELECTOR', 'Language', { width: 44, height: 40, config: { color: COLORS.headerText } }),
    ],
  }
}

function statusBar(t: TFunction): TemplateNode {
  return {
    type: 'PANEL',
    name: 'Status bar',
    height: 36,
    config: { background: COLORS.status, borderColor: COLORS.status, radius: 0, shadow: false },
    layout: { mode: 'flex', direction: 'row', align: 'center', gap: 16, padding: { left: 24, right: 24 } },
    item: { width: 'fill' },
    children: [
      widget(t, 'INDICATOR', 'Connection', {
        width: 140,
        height: 28,
        config: { label: t('designer.templates.content.connected'), state: 'on' },
      }),
      text('Status text', t('designer.templates.content.statusText'), {
        fontSize: 13,
        color: COLORS.muted,
        item: { width: 'fill' },
        height: 28,
      }),
    ],
  }
}

function kpiRow(t: TFunction): TemplateNode {
  const labels = ['kpiProduction', 'kpiEfficiency', 'kpiEnergy', 'kpiQuality'] as const
  return box(
    'KPI row',
    { mode: 'flex', direction: 'row', gap: 16 },
    { width: 'fill' },
    labels.map((key, index) =>
      widget(t, 'NUMERIC_VALUE', `KPI ${index + 1}`, {
        height: 120,
        item: { width: 'fill', height: 'fill', minWidth: 160 },
        config: { label: t(`designer.templates.content.${key}`) },
      }),
    ),
    { height: 120 },
  )
}

const BODY_LAYOUT = (direction: 'row' | 'column'): AutoLayoutConfig => ({
  mode: 'flex',
  direction,
  gap: 16,
  padding: 16,
})

function dashboard(t: TFunction): TemplateNode {
  const nav = ['navOverview', 'navProcess', 'navTrends', 'navAlarms'] as const
  return page(
    t,
    box('Body', BODY_LAYOUT('row'), FILL, [
      card(
        'Navigation',
        t('designer.templates.content.navigation'),
        { mode: 'flex', direction: 'column', gap: 8, padding: 12 },
        { height: 'fill' },
        nav.map((key) =>
          widget(t, 'NAVIGATION_BUTTON', t(`designer.templates.content.${key}`), {
            height: 44,
            item: { width: 'fill' },
            config: { text: t(`designer.templates.content.${key}`) },
          }),
        ),
        { width: 240 },
      ),
      box('Content', { mode: 'flex', direction: 'column', gap: 16 }, FILL, [
        kpiRow(t),
        box('Charts', { mode: 'grid', columns: ['2fr', '1fr'], gap: 16 }, FILL, [
          widget(t, 'REALTIME_TREND', 'Trend', { config: { title: t('designer.templates.content.trend') } }),
          widget(t, 'ALARM_LIST', 'Alarms', { config: { title: t('designer.templates.content.alarms') } }),
        ]),
      ]),
    ]),
    t('designer.templates.content.dashboardTitle'),
  )
}

function monitorGrid(t: TFunction): TemplateNode {
  return page(
    t,
    box(
      'Body',
      { mode: 'grid', columns: ['1fr', '1fr'], rows: ['1fr', '1fr'], gap: 16, padding: 16 },
      FILL,
      [1, 2, 3, 4].map((index) =>
        card(
          `Area ${index}`,
          t('designer.templates.content.area', { index }),
          { mode: 'flex', direction: 'row', gap: 12, wrap: true },
          {},
          [],
        ),
      ),
    ),
    t('designer.templates.content.monitorTitle'),
  )
}

function equipmentCards(t: TFunction): TemplateNode {
  return page(
    t,
    box(
      'Body',
      { mode: 'flex', direction: 'row', gap: 16, padding: 16, wrap: true },
      FILL,
      [1, 2, 3, 4, 5, 6, 7, 8].map((index) =>
        card(
          `Equipment ${index}`,
          t('designer.templates.content.equipment', { index }),
          { mode: 'flex', direction: 'column', gap: 12 },
          // At least 400 px wide: 4 cards per line on 1920 px, 3 on 1280 px, 2 on 1024 px.
          { width: 'fill', minWidth: 400, height: 'fill', minHeight: 176 },
          [
            widget(t, 'INDICATOR', 'State', { height: 40, item: { width: 'fill' } }),
            widget(t, 'PROGRESS_BAR', 'Load', { height: 52, item: { width: 'fill' } }),
          ],
        ),
      ),
    ),
    t('designer.templates.content.equipmentTitle'),
  )
}

function listDetail(t: TFunction): TemplateNode {
  return page(
    t,
    box('Body', BODY_LAYOUT('row'), FILL, [
      card(
        'List',
        t('designer.templates.content.list'),
        { mode: 'flex', direction: 'column', gap: 8, padding: 12 },
        { height: 'fill' },
        [1, 2, 3, 4, 5, 6].map((index) =>
          widget(t, 'BUTTON', `Item ${index}`, {
            height: 44,
            item: { width: 'fill' },
            config: { text: t('designer.templates.content.listItem', { index }), variant: 'secondary' },
          }),
        ),
        { width: 360 },
      ),
      card(
        'Detail',
        t('designer.templates.content.detail'),
        { mode: 'grid', columns: ['1fr', '1fr'], rows: ['1fr', '1fr'], gap: 16 },
        FILL,
        [
          widget(t, 'GAUGE', 'Gauge 1'),
          widget(t, 'GAUGE', 'Gauge 2'),
          widget(t, 'REALTIME_TREND', 'Trend', {
            item: { columnSpan: 2 },
            config: { title: t('designer.templates.content.trend') },
          }),
        ],
      ),
    ]),
    t('designer.templates.content.listDetailTitle'),
  )
}

function trendAlarm(t: TFunction): TemplateNode {
  return page(
    t,
    box('Body', BODY_LAYOUT('column'), FILL, [
      widget(t, 'REALTIME_TREND', 'Trend', { item: FILL, config: { title: t('designer.templates.content.trend') } }),
      widget(t, 'ALARM_LIST', 'Alarms', {
        height: 280,
        item: { width: 'fill' },
        config: { title: t('designer.templates.content.alarms') },
      }),
    ]),
    t('designer.templates.content.trendAlarmTitle'),
  )
}

function controlPanel(t: TFunction): TemplateNode {
  return page(
    t,
    box('Body', BODY_LAYOUT('row'), FILL, [
      // Free canvas for drawing the process (no auto layout inside).
      {
        type: 'PANEL',
        name: 'Process',
        item: FILL,
        config: {
          background: COLORS.card,
          borderColor: COLORS.border,
          radius: 12,
          shadow: true,
          title: t('designer.templates.content.process'),
        },
      },
      card(
        'Controls',
        t('designer.templates.content.controls'),
        { mode: 'flex', direction: 'column', gap: 12 },
        { height: 'fill' },
        [
          widget(t, 'PUSH_BUTTON', 'Start', {
            height: 48,
            item: { width: 'fill' },
            config: { text: t('designer.templates.content.start') },
          }),
          widget(t, 'BUTTON', 'Stop', {
            height: 48,
            item: { width: 'fill' },
            config: { text: t('designer.templates.content.stop'), variant: 'secondary' },
          }),
          widget(t, 'SWITCH', 'Auto mode', {
            height: 48,
            item: { width: 'fill' },
            config: { label: t('designer.templates.content.autoMode') },
          }),
          widget(t, 'NUMERIC_INPUT', 'Setpoint', { height: 44, item: { width: 'fill' } }),
          widget(t, 'SLIDER', 'Speed', { height: 48, item: { width: 'fill' } }),
        ],
        { width: 340 },
      ),
    ]),
    t('designer.templates.content.controlTitle'),
  )
}

function infoCard(t: TFunction): TemplateNode {
  return card('Card', t('designer.templates.content.cardTitle'), { mode: 'flex', direction: 'column', gap: 12 }, {}, [
    text('Description', t('designer.templates.content.cardText'), {
      fontSize: 14,
      color: COLORS.muted,
      item: { width: 'fill', height: 'fill' },
    }),
    widget(t, 'PROGRESS_BAR', 'Progress', { height: 52, item: { width: 'fill' } }),
    box(
      'Actions',
      { mode: 'flex', direction: 'row', gap: 8 },
      { width: 'fill' },
      [
        widget(t, 'BUTTON', 'Primary', {
          item: { width: 'fill', height: 'fill' },
          config: { text: t('designer.templates.content.open') },
        }),
        widget(t, 'BUTTON', 'Secondary', {
          item: { width: 'fill', height: 'fill' },
          config: { text: t('designer.templates.content.details'), variant: 'secondary' },
        }),
      ],
      { height: 44 },
    ),
  ])
}

function settingsForm(t: TFunction): TemplateNode {
  const row = (name: string, label: string, field: TemplateNode) =>
    box(
      name,
      { mode: 'flex', direction: 'row', align: 'center', gap: 12 },
      { width: 'fill' },
      [text(`${name} label`, label, { fontSize: 14, width: 140, height: 32 }), { ...field, item: { width: 'fill' } }],
      { height: 44 },
    )
  return card(
    'Settings',
    t('designer.templates.content.settings'),
    { mode: 'flex', direction: 'column', gap: 12 },
    {},
    [
      row('Name row', t('designer.templates.content.fieldName'), widget(t, 'TEXT_INPUT', 'Name', { height: 44 })),
      row(
        'Setpoint row',
        t('designer.templates.content.fieldSetpoint'),
        widget(t, 'NUMERIC_INPUT', 'Setpoint', { height: 44 }),
      ),
      row('Mode row', t('designer.templates.content.fieldMode'), widget(t, 'SELECT', 'Mode', { height: 44 })),
      box('Actions', { mode: 'flex', direction: 'row', justify: 'end', gap: 8 }, { width: 'fill', height: 'fill' }, [
        widget(t, 'BUTTON', 'Cancel', {
          width: 120,
          height: 44,
          config: { text: t('common.cancel'), variant: 'secondary' },
        }),
        widget(t, 'BUTTON', 'Save', { width: 120, height: 44, config: { text: t('common.save') } }),
      ]),
    ],
  )
}

const BUILDERS: Record<LayoutTemplateKey, (t: TFunction) => TemplateNode> = {
  dashboard,
  monitorGrid,
  equipmentCards,
  listDetail,
  trendAlarm,
  controlPanel,
  headerBar: (t) => headerBar(t, t('designer.templates.content.dashboardTitle')),
  kpiRow,
  infoCard,
  settingsForm,
  statusBar,
}

/**
 * Definition of template `key` laid out at `size`, ready for
 * `instantiateSymbol`. Widgets have local ids and geometry relative to the
 * template's top-left corner.
 */
export function buildLayoutTemplate(
  key: LayoutTemplateKey,
  t: TFunction,
  size: { width: number; height: number },
): SymbolDefinition {
  const root = BUILDERS[key](t)
  const flat: Array<{ node: TemplateNode; id: string; parentId: string | null; x: number; y: number }> = []
  const visit = (node: TemplateNode, parentId: string | null, x: number, y: number) => {
    const id = `t${flat.length + 1}`
    flat.push({ node, id, parentId, x, y })
    // Staggered start positions give the reading order the layout uses for children.
    node.children?.forEach((child, index) => visit(child, id, x + index * 10, y + index * 10))
  }
  visit(root, null, 0, 0)

  const widgets = flat.map(({ node, id, parentId, x, y }, index) =>
    normalizeWidget({
      id,
      screenId: '',
      type: node.type,
      name: node.name,
      parentWidgetId: parentId,
      x,
      y,
      width: parentId ? (node.width ?? 120) : size.width,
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
