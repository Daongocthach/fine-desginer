import type { TFunction } from 'i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import type { ScadaPalette } from './scada-templates.utils'
import type { TemplateNode, TemplateNodeAction } from './template-nodes.utils'

/**
 * Simple factory screens: equipment grid (card → detail popup), settings,
 * trends (pie / bar / area) and a history table with search and status filter.
 *
 * Drawn for 1680 × 945 and scaled to the screen. Like the SCADA kit, dynamic
 * widgets store no values: they are `strictData` with `sample*` keys only, so
 * the runtime shows real tag values once the widgets are bound.
 */

export const FACTORY_SCREEN_SIZE = { width: 1680, height: 945 } as const

type Rect = { x: number; y: number; width: number; height: number }

const PAD = 24
const CONTENT_TOP = 96

function node(
  type: string,
  name: string,
  rect: Rect,
  config: WidgetConfig,
  extra: Partial<Pick<TemplateNode, 'children' | 'ref' | 'actions'>> = {},
): TemplateNode {
  return { type, name, ...rect, config, ...extra }
}

const strict = (config: WidgetConfig): WidgetConfig => ({ strictData: true, ...config })

function text(name: string, value: string, rect: Rect, config: WidgetConfig = {}): TemplateNode {
  return node('TEXT', name, rect, {
    text: value,
    fontSize: 14,
    align: 'left',
    verticalAlign: 'middle',
    wrap: true,
    lineHeight: 1.2,
    ...config,
  })
}

function card(p: ScadaPalette, name: string, title: string, rect: Rect, children: TemplateNode[]): TemplateNode {
  return node(
    'PANEL',
    name,
    rect,
    {
      title,
      titleFontSize: 16,
      titleFontWeight: 700,
      titleColor: p.text,
      headerPadding: 16,
      dividerColor: p.softBorder,
      background: p.panel,
      borderColor: p.border,
      borderWidth: 1,
      radius: 12,
      shadowSize: 'sm',
    },
    { children },
  )
}

/** Page background with a title and subtitle; content starts at CONTENT_TOP. */
function page(p: ScadaPalette, name: string, title: string, subtitle: string, children: TemplateNode[]): TemplateNode {
  const { width, height } = FACTORY_SCREEN_SIZE
  return node(
    'PANEL',
    name,
    { x: 0, y: 0, width, height },
    { background: p.page, borderColor: 'transparent', radius: 0 },
    {
      children: [
        text(
          'Title',
          title,
          { x: PAD, y: 18, width: 900, height: 38 },
          { fontSize: 26, fontWeight: 700, color: p.text },
        ),
        text('Subtitle', subtitle, { x: PAD, y: 56, width: 900, height: 24 }, { fontSize: 14, color: p.muted }),
        ...children,
      ],
    },
  )
}

function button(name: string, label: string, rect: Rect, background: string, textColor = '#ffffff'): TemplateNode {
  return node('BUTTON', name, rect, {
    text: label,
    label,
    variant: 'primary',
    background,
    hoverBackground: background,
    textColor,
    fontSize: 14,
  })
}

/* --------------------------------------------------------------- equipment */

const MACHINE_KINDS = [
  { icon: 'cog', prefix: 'CNC', key: 'kindCnc' },
  { icon: 'rotate-cw', prefix: 'PMP', key: 'kindPump' },
  { icon: 'fan', prefix: 'FAN', key: 'kindFan' },
  { icon: 'cog', prefix: 'CVY', key: 'kindConveyor' },
  { icon: 'flame', prefix: 'OVN', key: 'kindOven' },
] as const

const OWNERS = [
  'Nguyễn Văn An',
  'Trần Thị Bình',
  'Lê Hoàng Cường',
  'Phạm Minh Dũng',
  'Võ Thị Hà',
  'Đặng Quốc Huy',
  'Bùi Thanh Long',
  'Hoàng Thị Mai',
]

export const EQUIPMENT_ROWS = 5
export const EQUIPMENT_COLUMNS = 6

export interface MockMachine {
  index: number
  row: number
  icon: string
  code: string
  name: string
  owner: string
  running: boolean
}

/** The mock machines of the equipment screen, row by row. */
export function mockMachines(t: TFunction): MockMachine[] {
  const machines: MockMachine[] = []
  for (let row = 0; row < EQUIPMENT_ROWS; row += 1) {
    const kind = MACHINE_KINDS[row % MACHINE_KINDS.length]
    for (let column = 0; column < EQUIPMENT_COLUMNS; column += 1) {
      const index = row * EQUIPMENT_COLUMNS + column
      const number = String(column + 1).padStart(2, '0')
      machines.push({
        index,
        row,
        icon: kind.icon,
        code: `${kind.prefix}-${row + 1}${number}`,
        name: `${t(`designer.templates.factory.${kind.key}`)} ${number}`,
        owner: OWNERS[index % OWNERS.length],
        running: (index * 7) % 5 !== 0,
      })
    }
  }
  return machines
}

function statusBadge(icon: string, name: string, rect: Rect, running: boolean, fontSize = 11): TemplateNode {
  return node(
    'ICON',
    name,
    rect,
    strict({
      iconSet: 'lucide',
      icon,
      iconStatusEnabled: true,
      iconStatusProperty: 'running',
      iconShowStatus: true,
      iconHideGraphic: true,
      badgeStyle: 'solid',
      fontSize,
      sampleValue: running ? 'running' : 'stopped',
    }),
  )
}

function machinePopup(t: TFunction, p: ScadaPalette, machine: MockMachine, ref: string): TemplateNode {
  const k = (key: string) => t(`designer.templates.factory.${key}`)
  const { width, height } = FACTORY_SCREEN_SIZE
  const w = 440
  const h = 250
  const label = (name: string, value: string, y: number) =>
    text(name, value, { x: 24, y, width: 150, height: 28 }, { fontSize: 14, color: p.muted })
  const value = (name: string, value: string, y: number) =>
    text(name, value, { x: 180, y, width: w - 204, height: 28 }, { fontSize: 15, fontWeight: 600, color: p.text })
  return node(
    'POPUP',
    `${machine.name} – ${k('detail')}`,
    { x: Math.round((width - w) / 2), y: Math.round((height - h) / 2), width: w, height: h },
    {
      title: `${machine.name} – ${k('detail')}`,
      background: p.panel,
      borderColor: p.border,
      borderWidth: 1,
      radius: 12,
      backdropColor: 'rgba(15, 23, 42, 0.55)',
      closeOnBackdrop: true,
    },
    {
      ref,
      children: [
        label('Status label', k('status'), 64),
        statusBadge(machine.icon, k('status'), { x: 180, y: 64, width: 120, height: 28 }, machine.running, 12),
        label('Code label', k('machineCode'), 108),
        value('Code', machine.code, 108),
        label('Owner label', k('owner'), 152),
        value('Owner', machine.owner, 152),
        label('Name label', k('machineName'), 196),
        value('Name', machine.name, 196),
      ],
    },
  )
}

export function buildEquipmentScreen(t: TFunction, p: ScadaPalette): TemplateNode {
  const k = (key: string) => t(`designer.templates.factory.${key}`)
  const { width, height } = FACTORY_SCREEN_SIZE
  const gapX = 16
  const gapY = 14
  const cardW = Math.floor((width - PAD * 2 - gapX * (EQUIPMENT_COLUMNS - 1)) / EQUIPMENT_COLUMNS)
  const cardH = Math.floor((height - CONTENT_TOP - PAD - gapY * (EQUIPMENT_ROWS - 1)) / EQUIPMENT_ROWS)
  const cards: TemplateNode[] = []
  const popups: TemplateNode[] = []
  for (const machine of mockMachines(t)) {
    const column = machine.index % EQUIPMENT_COLUMNS
    const ref = `popup${machine.index + 1}`
    const open: TemplateNodeAction[] = [{ event: 'CLICK', action: 'OPEN_POPUP', targetRef: ref }]
    const symbolSize = Math.min(cardH - 56, 96)
    cards.push(
      node(
        'PANEL',
        machine.name,
        {
          x: PAD + column * (cardW + gapX),
          y: CONTENT_TOP + machine.row * (cardH + gapY),
          width: cardW,
          height: cardH,
        },
        {
          background: p.panel,
          borderColor: p.border,
          borderWidth: 1,
          radius: 12,
          shadowSize: 'sm',
          cursor: 'pointer',
        },
        {
          actions: open,
          children: [
            node(
              'ICON',
              `${machine.name} – ${k('image')}`,
              { x: Math.round((cardW - symbolSize) / 2), y: 8, width: symbolSize, height: symbolSize },
              strict({
                iconSet: 'lucide',
                icon: machine.icon,
                iconStatusEnabled: true,
                iconStatusProperty: 'running',
                label: machine.name,
                sampleValue: machine.running ? 'running' : 'stopped',
              }),
              { actions: open },
            ),
            {
              ...text(
                `${machine.name} – ${k('machineName')}`,
                machine.name,
                { x: 12, y: cardH - 38, width: cardW - 112, height: 28 },
                { fontSize: 15, fontWeight: 700, color: p.text, wrap: false },
              ),
              actions: open,
            },
            {
              ...statusBadge(
                machine.icon,
                `${machine.name} – ${k('status')}`,
                { x: cardW - 96, y: cardH - 36, width: 84, height: 24 },
                machine.running,
              ),
              actions: open,
            },
          ],
        },
      ),
    )
    popups.push(machinePopup(t, p, machine, ref))
  }
  return page(p, k('equipmentTitle'), k('equipmentTitle'), k('equipmentSubtitle'), [...cards, ...popups])
}

/* ---------------------------------------------------------------- settings */

export function buildSettingsScreen(t: TFunction, p: ScadaPalette): TemplateNode {
  const k = (key: string) => t(`designer.templates.factory.${key}`)
  const { width } = FACTORY_SCREEN_SIZE
  const half = Math.floor((width - PAD * 3) / 2)
  const rightX = PAD * 2 + half
  const desc = (name: string, value: string, rect: Rect) => text(name, value, rect, { fontSize: 14, color: p.muted })
  return page(p, k('settingsTitle'), k('settingsTitle'), k('settingsSubtitle'), [
    card(p, 'Language', k('languageTitle'), { x: PAD, y: CONTENT_TOP, width: half, height: 220 }, [
      desc('Language hint', k('languageHint'), { x: 20, y: 70, width: half - 120, height: 48 }),
      node(
        'LANGUAGE_SELECTOR',
        k('languageTitle'),
        { x: half - 84, y: 68, width: 56, height: 56 },
        { color: p.accent, iconSize: 26 },
      ),
      text(
        'Language current',
        k('languageCurrent'),
        { x: 20, y: 140, width: half - 40, height: 28 },
        { fontSize: 14, color: p.text },
      ),
    ]),
    card(p, 'Listening', k('listenTitle'), { x: rightX, y: CONTENT_TOP, width: half, height: 220 }, [
      desc('Listening hint', k('listenHint'), { x: 20, y: 64, width: half - 40, height: 44 }),
      node(
        'INDICATOR',
        k('listenState'),
        { x: 20, y: 116, width: 260, height: 32 },
        strict({
          label: k('listenState'),
          showStateText: true,
          stateLabels: { on: { label: k('listening') }, off: { label: k('notListening') } },
          sampleValue: true,
          textColor: p.text,
        }),
      ),
      button('Stop listening', k('stopListening'), { x: 20, y: 160, width: 200, height: 42 }, p.bad),
      button('Resume listening', k('resumeListening'), { x: 236, y: 160, width: 200, height: 42 }, p.ok),
    ]),
    card(p, 'System', k('systemTitle'), { x: PAD, y: CONTENT_TOP + 244, width: width - PAD * 2, height: 170 }, [
      desc('System hint', k('systemHint'), { x: 20, y: 64, width: width - PAD * 2 - 40, height: 28 }),
      button('Refresh', k('refresh'), { x: 20, y: 106, width: 180, height: 42 }, p.accent),
      button('Save', k('save'), { x: 216, y: 106, width: 180, height: 42 }, p.accent),
      button('Reset', k('reset'), { x: 412, y: 106, width: 200, height: 42 }, p.soft, p.text),
    ]),
  ])
}

/* ------------------------------------------------------------------ trends */

const OUTPUT_SAMPLE = [42, 48, 51, 47, 55, 61, 58, 64, 70, 66, 72, 69, 75, 71, 78, 74]
const ENERGY_SAMPLE = [30, 32, 35, 33, 38, 41, 40, 44, 47, 45, 49, 48, 52, 50, 54, 53]

export function buildTrendScreen(t: TFunction, p: ScadaPalette): TemplateNode {
  const k = (key: string) => t(`designer.templates.factory.${key}`)
  const { width, height } = FACTORY_SCREEN_SIZE
  const half = Math.floor((width - PAD * 3) / 2)
  const topH = 400
  const bottomY = CONTENT_TOP + topH + PAD
  const bottomH = height - bottomY - PAD
  const chartRect = (w: number, h: number): Rect => ({ x: 16, y: 56, width: w - 32, height: h - 72 })
  const chartText = {
    textColor: p.text,
    gridColor: p.softBorder,
    showLegend: true,
    legendPosition: 'top',
    showStatus: false,
  }
  return page(p, k('trendTitle'), k('trendTitle'), k('trendSubtitle'), [
    card(p, 'Pie card', k('pieTitle'), { x: PAD, y: CONTENT_TOP, width: half, height: topH }, [
      node(
        'PIE_CHART',
        k('pieTitle'),
        chartRect(half, topH),
        strict({
          title: '',
          donutHoleSize: 0,
          unit: '',
          ...chartText,
          legendPosition: 'right',
          series: [
            { id: 'series_1', name: k('running'), color: p.ok },
            { id: 'series_2', name: k('stopped'), color: '#64748b' },
            { id: 'series_3', name: k('maintenance'), color: p.warn },
          ],
        }),
      ),
    ]),
    card(p, 'Bar card', k('barTitle'), { x: PAD * 2 + half, y: CONTENT_TOP, width: half, height: topH }, [
      node(
        'CHART',
        k('barTitle'),
        chartRect(half, topH),
        strict({
          title: '',
          chartType: 'bar',
          unit: k('unitPieces'),
          min: 0,
          ...chartText,
          series: [1, 2, 3, 4, 5].map((index) => ({
            id: `series_${index}`,
            name: t('designer.templates.factory.line', { index }),
          })),
        }),
      ),
    ]),
    card(p, 'Area card', k('areaTitle'), { x: PAD, y: bottomY, width: width - PAD * 2, height: bottomH }, [
      node(
        'AREA_CHART',
        k('areaTitle'),
        chartRect(width - PAD * 2, bottomH),
        strict({
          title: '',
          areaMode: 'standard',
          min: 0,
          max: 100,
          valueAxis: true,
          timeFormat: 'HH:mm:ss',
          maxPoints: 120,
          ...chartText,
          legendAlign: 'end',
          series: [
            { id: 'series_1', name: k('outputSeries'), color: p.accent, lineWidth: 2 },
            { id: 'series_2', name: k('energySeries'), color: p.ok, lineWidth: 2 },
          ],
          sampleSeries: [OUTPUT_SAMPLE, ENERGY_SAMPLE],
          sampleIntervalMs: 5000,
        }),
      ),
    ]),
  ])
}

/* ----------------------------------------------------------------- history */

export function buildHistoryScreen(t: TFunction, p: ScadaPalette): TemplateNode {
  const k = (key: string) => t(`designer.templates.factory.${key}`)
  const { width, height } = FACTORY_SCREEN_SIZE
  const tableW = width - PAD * 2
  const tableH = height - CONTENT_TOP - PAD
  const running = k('running')
  const stopped = k('stopped')
  const maintenance = k('maintenance')
  const machines = mockMachines(t)
  const statuses = [running, stopped, running, maintenance, running, stopped]
  const notes = [k('noteStart'), k('noteStop'), k('noteStart'), k('noteMaintenance'), k('noteStart'), k('noteOverload')]
  const rows = Array.from({ length: 14 }, (_, index) => {
    const machine = machines[(index * 7) % machines.length]
    const minutes = 9 * 60 + 52 - index * 17
    const time = `13/10/2026 ${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
    return {
      id: `r${index + 1}`,
      cells: {
        time: { text: time },
        code: { text: machine.code },
        name: { text: machine.name },
        status: { text: statuses[index % statuses.length] },
        owner: { text: machine.owner },
        note: { text: notes[index % notes.length] },
      },
    }
  })
  const toolbarY = 16
  return page(p, k('historyTitle'), k('historyTitle'), k('historySubtitle'), [
    node(
      'PANEL',
      k('historyTitle'),
      { x: PAD, y: CONTENT_TOP, width: tableW, height: tableH },
      { background: p.panel, borderColor: p.border, borderWidth: 1, radius: 12, shadowSize: 'sm' },
      {
        children: [
          text(
            'Table title',
            k('historyTable'),
            { x: 20, y: toolbarY, width: 400, height: 40 },
            {
              fontSize: 17,
              fontWeight: 700,
              color: p.text,
            },
          ),
          node(
            'TEXT_INPUT',
            k('search'),
            { x: tableW - 620, y: toolbarY, width: 360, height: 40 },
            {
              value: '',
              placeholder: k('searchPlaceholder'),
            },
          ),
          node(
            'SELECT',
            k('statusFilter'),
            { x: tableW - 244, y: toolbarY, width: 224, height: 40 },
            {
              value: 'all',
              options: [
                { label: k('allStatuses'), value: 'all' },
                { label: running, value: 'running' },
                { label: stopped, value: 'stopped' },
                { label: maintenance, value: 'maintenance' },
              ],
            },
          ),
          node(
            'TAG_TABLE',
            k('historyTable'),
            { x: 16, y: 72, width: tableW - 32, height: tableH - 88 },
            {
              title: '',
              showTitle: false,
              showColumnHeader: true,
              striped: true,
              headerBackground: p.soft,
              textColor: p.text,
              dividerColor: p.softBorder,
              fontSize: 14,
              pageSize: 10,
              columns: [
                { id: 'time', label: k('colTime'), kind: 'text', width: 200 },
                { id: 'code', label: k('machineCode'), kind: 'text', width: 150 },
                { id: 'name', label: k('machineName'), kind: 'text', width: 220 },
                { id: 'status', label: k('status'), kind: 'text', width: 160, align: 'center' },
                { id: 'owner', label: k('owner'), kind: 'text', width: 220 },
                { id: 'note', label: k('colNote'), kind: 'text' },
              ],
              rows,
              columnRules: {
                'c:status': [
                  { op: 'eq', value: running, color: p.okText, background: p.okSoft, bold: true },
                  { op: 'eq', value: stopped, color: '#334155', background: '#e2e8f0', bold: true },
                  { op: 'eq', value: maintenance, color: p.warnText, background: p.warnSoft, bold: true },
                ],
              },
            },
          ),
        ],
      },
    ),
  ])
}
