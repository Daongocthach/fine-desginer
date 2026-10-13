import type { TFunction } from 'i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import type { LayoutTemplateTheme } from '../constants/layout-templates.constants'
import type { TemplateNode, TemplateNodeSlot } from './template-nodes.utils'

/**
 * SCADA template kit ("Hệ thống bơm & bồn nước" look): a navy header and menu
 * around white section panels. Every piece is built from regular widgets with
 * absolute positions (relative to its parent), so after insertion each part can
 * be moved, resized, restyled and bound on its own.
 *
 * Values are never stored as data: dynamic widgets use `strictData` and only
 * carry `sampleValue`/`sampleRows`/`sampleSeries`, which the designer and the
 * previews show with a "sample" marker and the runtime ignores.
 */

export const SCADA_OVERVIEW_SIZE = { width: 1680, height: 945 } as const
export const SCADA_HEADER_HEIGHT = 76
export const SCADA_SIDEBAR_WIDTH = 188

export interface ScadaPalette {
  page: string
  panel: string
  border: string
  text: string
  muted: string
  soft: string
  softBorder: string
  chrome: string
  chromeBorder: string
  chromeText: string
  chromeMuted: string
  accent: string
  ok: string
  okSoft: string
  okText: string
  warn: string
  warnSoft: string
  warnText: string
  bad: string
  badSoft: string
  badText: string
  water: string
  readout: string
}

export function scadaPalette(theme: LayoutTemplateTheme): ScadaPalette {
  const shared = { accent: '#2185ed', ok: '#16a34a', warn: '#f59e0b', bad: '#dc2626', water: '#2563eb' }
  return theme === 'dark'
    ? {
        ...shared,
        page: '#081322',
        panel: '#0f1f35',
        border: '#1d3452',
        text: '#e7eef8',
        muted: '#8ea3bd',
        soft: '#14294a',
        softBorder: '#1f3a5f',
        chrome: 'linear-gradient(180deg, #0b1c33 0%, #071427 100%)',
        chromeBorder: '#1b3150',
        chromeText: '#ffffff',
        chromeMuted: '#9fb3cc',
        okSoft: '#123d2a',
        okText: '#4ade80',
        warnSoft: '#3f3212',
        warnText: '#fcd34d',
        badSoft: '#4a1d24',
        badText: '#fda4af',
        readout: '#0b1a30',
      }
    : {
        ...shared,
        page: '#e8edf4',
        panel: '#ffffff',
        border: '#dbe3ee',
        text: '#0f2744',
        muted: '#5b6b80',
        soft: '#f1f5f9',
        softBorder: '#e2e8f0',
        chrome: 'linear-gradient(180deg, #102b4c 0%, #0b1f3a 100%)',
        chromeBorder: '#1c3a60',
        chromeText: '#ffffff',
        chromeMuted: '#b4c6dc',
        okSoft: '#bbf7d0',
        okText: '#166534',
        warnSoft: '#fef08a',
        warnText: '#854d0e',
        badSoft: '#fecaca',
        badText: '#b91c1c',
        readout: '#0b2545',
      }
}

type Rect = { x: number; y: number; width: number; height: number }

function node(type: string, name: string, rect: Rect, config: WidgetConfig, children?: TemplateNode[]): TemplateNode {
  return { type, name, ...rect, config, ...(children ? { children } : {}) }
}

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

/** White section card with an uppercase title, optional icon, "view all" and extra header text. */
function section(
  p: ScadaPalette,
  name: string,
  title: string,
  rect: Rect,
  children: TemplateNode[],
  options: WidgetConfig = {},
): TemplateNode {
  return node(
    'PANEL',
    name,
    rect,
    {
      title,
      titleFontSize: 17,
      titleFontWeight: 700,
      titleUppercase: true,
      titleColor: p.text,
      headerPadding: 16,
      dividerColor: 'transparent',
      background: p.panel,
      borderColor: p.border,
      borderWidth: 1,
      radius: 12,
      shadowSize: 'sm',
      ...options,
    },
    children,
  )
}

const strict = (config: WidgetConfig): WidgetConfig => ({ strictData: true, ...config })

/** `item` reading the tags of `slots` once the template is inserted with a tag prefix. */
function withSlots(item: TemplateNode, ...slots: TemplateNodeSlot[]): TemplateNode {
  return { ...item, slots: [...(item.slots ?? []), ...slots] }
}

/** Slot names shared by the templates, so sections of one screen bind the same tags. */
export const SCADA_SLOTS = {
  activeAlarms: 'Alarm_ActiveCount',
  alarmList: 'Alarm_List',
  eventList: 'Event_List',
} as const

/** Alarm counters use editable basic widgets instead of a renderer-owned badge. */
function alarmCounter(name: string, rect: Rect, config: WidgetConfig = {}, slotLabel = name): TemplateNode {
  return node('GROUP', name, rect, { background: 'transparent', ...config }, [
    node(
      'ELLIPSE',
      `${name} circle`,
      { x: 0, y: 0, width: rect.width, height: rect.height },
      {
        fill: '#dc2626',
        stroke: '#f87171',
        background: '#dc2626',
        radius: 999,
        shadowSize: 'sm',
      },
    ),
    withSlots(
      node(
        'NUMERIC_VALUE',
        `${name} count`,
        { x: 0, y: 0, width: rect.width, height: rect.height },
        strict({
          layout: 'inline',
          sampleValue: 3,
          decimals: 0,
          fontSize: 11,
          fontWeight: 700,
          textColor: '#ffffff',
          textAlign: 'center',
          background: 'transparent',
        }),
      ),
      { suffix: SCADA_SLOTS.activeAlarms, label: slotLabel },
    ),
  ])
}

/* ------------------------------------------------------------------ header */

export function buildScadaHeader(t: TFunction, p: ScadaPalette, width: number): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  const h = SCADA_HEADER_HEIGHT
  const anchorRight = { layoutItem: { anchorX: 'right', anchorY: 'center' } }
  const narrow = width < 560
  const titleX = narrow ? 64 : 218
  // The right cluster keeps what fits next to a title of at least 180 px, in this order.
  let cursor = width - 20
  let room = cursor - titleX - 180
  const take = (own: number) => {
    if (own > room) return undefined
    room -= own
    cursor -= own
    return cursor
  }
  const userFull = take(176)
  const userX = userFull ?? take(44)
  const clockX = take(14 + 118)
  const alarmX = take(14 + 104)
  const connectionX = (['database', 'opcua', 'plc'] as const)
    .map((key) => [key, take(8 + 174)] as const)
    .filter((entry): entry is readonly [(typeof entry)[0], number] => entry[1] !== undefined)
    .reverse()
  const divider = (name: string, x: number): TemplateNode =>
    node(
      'PANEL',
      name,
      { x, y: 18, width: 1, height: h - 36 },
      {
        background: p.chromeBorder,
        borderColor: 'transparent',
        radius: 0,
        ...anchorRight,
      },
    )

  const children: TemplateNode[] = [
    node(
      'IMAGE',
      'Finepro logo',
      { x: 18, y: 16, width: narrow ? 38 : 168, height: 44 },
      {
        src: '/images/finepro-automation-logo-dark.png',
        alt: 'Finepro Automation',
        objectFit: 'contain',
      },
    ),
  ]
  if (!narrow) children.push(divider('Brand divider', 198))
  const titleWidth = Math.max(1, Math.min(600, cursor - titleX - 16))
  children.push(
    text(
      'Title',
      k('title'),
      { x: titleX, y: 10, width: titleWidth, height: 32 },
      {
        fontSize: narrow ? 18 : 23,
        fontWeight: 700,
        color: p.chromeText,
      },
    ),
    text(
      'Subtitle',
      k('subtitle'),
      { x: titleX, y: 42, width: titleWidth, height: 24 },
      {
        fontSize: narrow ? 13 : 15,
        color: p.chromeMuted,
      },
    ),
  )
  connectionX.forEach(([key, x], index) => {
    children.push(
      node(
        'PANEL',
        k(`conn.${key}`),
        { x: x + 8, y: 8, width: 174, height: 60 },
        {
          background: p.chrome,
          borderColor: p.chromeBorder,
          borderWidth: 1,
          radius: 10,
          shadowSize: 'sm',
          ...anchorRight,
        },
        [
          node(
            'ELLIPSE',
            `${k(`conn.${key}`)} status`,
            { x: 77, y: 7, width: 20, height: 20 },
            { fill: p.ok, stroke: p.okText, background: p.ok, radius: 999, shadowSize: 'md' },
          ),
          text(
            `${k(`conn.${key}`)} label`,
            k(`conn.${key}`),
            { x: 4, y: 33, width: 166, height: 18 },
            { color: p.chromeText, fontSize: 13, align: 'center' },
          ),
        ],
      ),
    )
    if (index > 0) children.push(divider(`Connection divider ${index}`, x + 2))
  })
  if (alarmX !== undefined) {
    children.push(
      divider('Alarm divider', alarmX + 6),
      node(
        'ICON',
        k('alarms'),
        { x: alarmX + 48, y: 10, width: 36, height: 36 },
        {
          iconSet: 'lucide',
          icon: 'bell',
          color: '#ef4444',
          strokeWidth: 2.2,
          ...anchorRight,
        },
      ),
      alarmCounter(
        'Header alarm counter',
        { x: alarmX + 72, y: 5, width: 22, height: 22 },
        anchorRight,
        k('activeAlarmCount'),
      ),
      text(
        'Alarm label',
        k('alarms'),
        { x: alarmX + 14, y: 48, width: 104, height: 18 },
        {
          fontSize: 13,
          color: '#f87171',
          fontWeight: 600,
          align: 'center',
          ...anchorRight,
        },
      ),
    )
  }
  if (clockX !== undefined) {
    children.push(
      divider('Clock divider', clockX + 6),
      node(
        'DATETIME',
        'Clock',
        { x: clockX + 14, y: 14, width: 118, height: 48 },
        {
          layout: 'stacked',
          dateFirst: true,
          fontSize: 20,
          bold: true,
          textColor: p.chromeText,
          dateColor: p.chromeMuted,
          textAlign: 'center',
          ...anchorRight,
        },
      ),
    )
  }
  if (userX !== undefined) {
    children.push(
      node(
        'ICON',
        'User avatar',
        { x: userX, y: 16, width: 44, height: 44 },
        {
          iconSet: 'lucide',
          icon: 'circle-user-round',
          color: p.chromeMuted,
          strokeWidth: 1.6,
          ...anchorRight,
        },
      ),
    )
  }
  if (userFull !== undefined) {
    children.push(
      text(
        'Operator',
        k('operator'),
        { x: userFull + 52, y: 14, width: 124, height: 24 },
        {
          textSource: 'viewer',
          fontSize: 15,
          fontWeight: 600,
          color: p.chromeText,
          ...anchorRight,
        },
      ),
      text(
        'Session',
        k('signedIn'),
        { x: userFull + 52, y: 38, width: 124, height: 22 },
        {
          fontSize: 13,
          color: p.chromeMuted,
          ...anchorRight,
        },
      ),
    )
  }
  return node(
    'PANEL',
    'App header',
    { x: 0, y: 0, width, height: h },
    { background: p.chrome, borderColor: 'transparent', radius: 0, layoutItem: { width: 'fill' } },
    children,
  )
}

/* ----------------------------------------------------------------- sidebar */

export const SCADA_MENU = [
  ['house', 'overview'],
  ['cog', 'equipment'],
  ['chart-spline', 'trends'],
  ['bell', 'alarms'],
  ['clock', 'history'],
  ['file-text', 'reports'],
  ['settings', 'settings'],
] as const

export function buildScadaSidebar(
  t: TFunction,
  p: ScadaPalette,
  height: number,
  width = SCADA_SIDEBAR_WIDTH,
): TemplateNode {
  const items = SCADA_MENU.map(([icon, key], index): TemplateNode =>
    node(
      'NAVIGATION_BUTTON',
      `nav${key[0].toUpperCase()}${key.slice(1)}`,
      { x: 10, y: 12 + index * 62, width: width - 20, height: 52 },
      {
        text: t(`designer.templates.scada.menu.${key}`),
        icon,
        iconSize: 21,
        iconGap: 12,
        fontSize: 15,
        contentAlign: 'start',
        showIcon: false,
        active: index === 0,
        activeBackground: p.accent,
        textColor: p.chromeMuted,
        background: 'transparent',
        layoutItem: { anchorX: 'stretch', anchorY: 'top' },
      },
    ),
  )
  items.push(
    alarmCounter(
      'Sidebar alarm counter',
      { x: width - 42, y: 12 + 3 * 62 + 15, width: 22, height: 22 },
      { layoutItem: { anchorX: 'right', anchorY: 'top' } },
      t('designer.templates.scada.activeAlarmCount'),
    ),
  )
  return node(
    'PANEL',
    'Sidebar',
    { x: 0, y: 0, width, height },
    { background: p.chrome, borderColor: 'transparent', radius: 0, layoutItem: { height: 'fill' } },
    items,
  )
}

/* ---------------------------------------------------------- process panel */

function pipe(name: string, rect: Rect, config: WidgetConfig = {}): TemplateNode {
  const vertical = rect.height > rect.width
  return node('ICON', name, rect, {
    ...{
      appearance: '3d',
      direction: vertical ? 'vertical' : 'horizontal',
      thickness: 16,
      color: '#3b8ee8',
      flowing: false,
      ...config,
    },
    ...{
      iconSet: 'svg',
      svg: vertical
        ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 100" preserveAspectRatio="none"><rect x="1" y="0" width="10" height="100" rx="2" fill="currentColor"/></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 12" preserveAspectRatio="none"><rect x="0" y="1" width="100" height="10" rx="2" fill="currentColor"/></svg>',
      iconStatusEnabled: true,
      iconStatusProperty: 'flowing',
      iconShowStatus: false,
      runningColor: '#38bdf8',
      stoppedColor: '#94a3b8',
    },
  })
}

/** Tag-name start of pump `index` in a station: `P101_`, `P102_`, … */
const pumpScope = (index: number) => `P10${index}_`

/** Parameter card of one pump: name, state badge and three readings. */
function pumpCard(
  t: TFunction,
  p: ScadaPalette,
  index: number,
  rect: Rect,
  sample: { running: boolean },
  /** Start of the card's tag names (`P101_` in a station, empty for a single pump unit). */
  scope = pumpScope(index),
): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  const name = t('designer.templates.scada.pumpName', { index: String(index).padStart(2, '0') })
  const slot = (suffix: string, label: string): TemplateNodeSlot => ({
    suffix: `${scope}${suffix}`,
    label: `${name} · ${label}`,
  })
  const row = (
    label: string,
    unit: string,
    decimals: number,
    y: number,
    sampleValue: number,
    suffix: string,
  ): TemplateNode =>
    withSlots(
      node(
        'NUMERIC_VALUE',
        label,
        { x: 8, y, width: rect.width - 16, height: 26 },
        strict({
          layout: 'row',
          label,
          unit,
          decimals,
          fontSize: 14,
          fontWeight: 700,
          labelColor: p.muted,
          labelFontSize: 13,
          textColor: p.text,
          monospace: false,
          sampleValue,
        }),
      ),
      slot(suffix, label),
    )
  return node(
    'PANEL',
    `${name} card`,
    rect,
    { background: p.panel, borderColor: p.softBorder, borderWidth: 1, radius: 10, shadowSize: 'sm' },
    [
      text(
        `${name} label`,
        name,
        { x: 12, y: 8, width: 100, height: 26 },
        { fontSize: 16, fontWeight: 800, color: p.text },
      ),
      withSlots(
        node(
          'ICON',
          `${name} state`,
          { x: rect.width - 112, y: 9, width: 100, height: 24 },
          {
            ...strict({
              display: 'badge',
              badgeStyle: 'solid',
              fontSize: 12,
              sampleValue: sample.running ? 'running' : 'stopped',
            }),
            ...{
              display: 'badge',
              iconSet: 'lucide',
              icon: 'rotate-cw',
              iconStatusEnabled: true,
              iconStatusProperty: 'running',
              iconShowStatus: true,
              iconHideGraphic: true,
            },
          },
        ),
        slot('Running', k('state')),
      ),
      row(k('speed'), 'rpm', 0, 40, sample.running ? 1450 : 0, 'Speed'),
      row(k('current'), 'A', 1, 68, sample.running ? 12.4 : 0, 'Current'),
      row(k('dischargePressure'), 'bar', 1, 96, sample.running ? 3.2 : 0, 'Pressure'),
    ],
  )
}

export function buildProcessPanel(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  // Drawn for 1468 × 368; wider/narrower panels stretch the horizontal positions.
  const sx = rect.width / 1468
  const sy = rect.height / 368
  const r = (x: number, y: number, width: number, height: number): Rect => ({
    x: Math.round(x * sx),
    y: Math.round(y * sy),
    width: Math.max(1, Math.round(width * sx)),
    height: Math.max(1, Math.round(height * sy)),
  })
  // Keeps drawings undistorted: width follows the smaller scale.
  const s = Math.min(sx, sy)
  const fixed = (x: number, y: number, width: number, height: number): Rect => ({
    x: Math.round(x * sx),
    y: Math.round(y * sy),
    width: Math.round(width * s),
    height: Math.round(height * s),
  })
  const pump = (index: number, y: number, running: boolean): TemplateNode => {
    const name = t('designer.templates.scada.pumpName', { index: String(index).padStart(2, '0') })
    return withSlots(
      node('ICON', name, fixed(520, y, 240, 140), {
        ...strict({
          display: '3d',
          sampleValue: running ? 'running' : 'stopped',
        }),
        ...{
          iconSet: 'lucide',
          icon: 'rotate-cw',
          iconStatusEnabled: true,
          iconStatusProperty: 'running',
          iconShowStatus: true,
          iconHideGraphic: false,
        },
      }),
      { suffix: `${pumpScope(index)}Running`, label: `${name} · ${k('state')}` },
    )
  }

  return section(p, 'Process diagram', k('processTitle'), rect, [
    // Raw water basin → flow meter → pump manifold.
    withSlots(
      node('ICON', k('rawTank'), fixed(22, 104, 214, 222), {
        ...strict({
          appearance: '3d',
          shape: 'rect',
          label: k('rawTank'),
          code: 'LT-101',
          unit: 'm',
          min: 0,
          max: 3.5,
          decimals: 1,
          textColor: p.text,
          sampleValue: 2.1,
        }),
        ...{
          iconSet: 'scada',
          symbol: 'cylindrical-tank',
          iconLevelProperty: 'value',
          iconLevelColorProperty: 'color',
          scadaLevelMin: 0,
          scadaLevelMax: 100,
          scadaLevelColor: '#38bdf8',
          iconShowValue: true,
        },
      }),
      { suffix: 'LT101', label: `LT-101 · ${k('rawTank')}` },
    ),
    pipe('Pipe raw water', r(226, 259, 210, 16), { flanges: 'both', flowing: true }),
    withSlots(
      node(
        'NUMERIC_VALUE',
        'FT-101',
        fixed(282, 176, 90, 106),
        strict({
          layout: 'instrument',
          instrument: 'flow',
          code: 'FT-101',
          unit: 'm³/h',
          decimals: 1,
          sampleValue: 42.5,
        }),
      ),
      { suffix: 'FT101', label: `FT-101 · ${k('flowIn')}` },
    ),
    pipe('Manifold', r(422, 137, 16, 164)),
    pipe('Pump 01 suction', r(422, 137, 110, 16), { flowing: true }),
    pipe('Pump 02 suction', r(422, 285, 110, 16)),
    pump(1, 74, true),
    pump(2, 222, false),
    // Discharge: both pumps into one collector feeding the clean water tank.
    pipe('Pump 01 discharge riser', r(571, 56, 16, 46)),
    pipe('Pump 01 discharge', r(571, 56, 448, 16), { flowing: true }),
    pipe('Pump 02 discharge riser', r(571, 214, 16, 36)),
    pipe('Pump 02 discharge', r(571, 214, 448, 16)),
    pipe('Collector', r(1003, 56, 16, 174)),
    pipe('Tank inlet', r(1003, 142, 92, 16), { flowing: true, flanges: 'center' }),
    pumpCard(t, p, 1, r(786, 82, 200, 124), { running: true }),
    pumpCard(t, p, 2, r(786, 236, 200, 124), { running: false }),
    // Clean water tank → FT-201 / PT-201 → production.
    withSlots(
      node('ICON', k('cleanTank'), fixed(1050, 50, 234, 310), {
        ...strict({
          appearance: '3d',
          shape: 'cylinder',
          label: k('cleanTank'),
          code: 'LT-201',
          unit: '%',
          min: 0,
          max: 100,
          decimals: 0,
          showScale: true,
          sampleValue: 72,
        }),
        ...{
          iconSet: 'scada',
          symbol: 'cylindrical-tank',
          iconLevelProperty: 'value',
          iconLevelColorProperty: 'color',
          scadaLevelMin: 0,
          scadaLevelMax: 100,
          scadaLevelColor: '#38bdf8',
          iconShowValue: true,
        },
      }),
      { suffix: 'LT201', label: `LT-201 · ${k('cleanTank')}` },
    ),
    pipe('Tank outlet', r(1258, 296, 184, 16), { flowing: true }),
    withSlots(
      node(
        'NUMERIC_VALUE',
        'FT-201',
        fixed(1262, 222, 82, 96),
        strict({
          layout: 'instrument',
          instrument: 'flow',
          code: 'FT-201',
          unit: 'm³/h',
          decimals: 1,
          sampleValue: 38.7,
        }),
      ),
      { suffix: 'FT201', label: `FT-201 · ${k('flowOut')}` },
    ),
    withSlots(
      node(
        'NUMERIC_VALUE',
        'PT-201',
        fixed(1350, 220, 68, 78),
        strict({
          layout: 'instrument',
          instrument: 'pressure',
          code: 'PT-201',
          unit: 'bar',
          min: 0,
          max: 10,
          decimals: 1,
          sampleValue: 3.2,
        }),
      ),
      { suffix: 'PT201', label: `PT-201 · ${k('pressure')}` },
    ),
    pipe('Production riser', r(1426, 104, 16, 208), { flowing: true }),
    pipe('To production', r(1426, 96, 36, 32), { arrow: 'end', flowing: true }),
    text('To production label', k('toProduction'), r(1236, 62, 216, 26), {
      align: 'right',
      fontSize: 15,
      fontWeight: 800,
      color: p.text,
    }),
  ])
}

/* ------------------------------------------------------------ data panels */

export function buildKpiPanel(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  const tiles: Array<[string, string, string, string, number, number, string]> = [
    ['flowIn', 'droplets', '#2563eb', 'm³/h', 1, 42.5, 'FT101'],
    ['flowOut', 'droplet', '#0ea5e9', 'm³/h', 1, 38.7, 'FT201'],
    ['tankLevel', 'cylinder', '#2563eb', '%', 0, 72, 'LT201'],
    ['pressure', 'gauge', p.muted, 'bar', 1, 3.2, 'PT201'],
  ]
  const gap = 10
  const inner = rect.width - 28
  const tileWidth = Math.floor((inner - gap * (tiles.length - 1)) / tiles.length)
  return section(
    p,
    'Key figures',
    k('kpiTitle'),
    rect,
    tiles.map(([key, icon, color, unit, decimals, sampleValue, suffix], index) =>
      withSlots(
        node(
          'NUMERIC_VALUE',
          k(key),
          { x: 14 + index * (tileWidth + gap), y: 54, width: tileWidth, height: rect.height - 68 },
          strict({
            layout: 'tile',
            label: k(key),
            icon,
            iconSize: 32,
            iconColor: color,
            labelFontSize: 14,
            unit,
            decimals,
            fontSize: 30,
            fontWeight: 800,
            textColor: p.text,
            labelColor: p.text,
            unitColor: p.muted,
            background: p.soft,
            borderColor: p.softBorder,
            borderWidth: 1,
            radius: 10,
            sampleValue,
          }),
        ),
        { suffix, label: `${suffix.replace(/^([A-Z]+)/, '$1-')} · ${k(key)}` },
      ),
    ),
  )
}

export function buildStatusPanel(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  const rowHeight = Math.max(26, Math.floor((rect.height - 64) / 5))
  const valueBoxWidth = Math.round(Math.min(200, rect.width * 0.42))
  const row = (key: string, index: number, config: WidgetConfig): TemplateNode =>
    withSlots(
      node(
        'NUMERIC_VALUE',
        k(key),
        { x: 10, y: 52 + index * rowHeight, width: rect.width - 20, height: rowHeight },
        strict({
          layout: 'row',
          label: `${k(key)} :`,
          labelColor: p.text,
          labelFontSize: 14,
          fontSize: 15,
          fontWeight: 700,
          textColor: p.text,
          valueBoxWidth,
          valueBackground: p.soft,
          monospace: false,
          ...config,
        }),
      ),
      { suffix: `Station_${key[0].toUpperCase()}${key.slice(1)}`, label: k(key) },
    )
  return section(p, 'System status', k('statusTitle'), rect, [
    row('mode', 0, {
      format: 'text',
      valueMap: [
        { value: 1, label: k('modeAuto'), color: p.okText, background: p.okSoft },
        { value: 0, label: k('modeManual'), color: p.warnText, background: p.warnSoft },
      ],
      sampleValue: 1,
    }),
    row('state', 1, {
      format: 'text',
      valueMap: [
        { value: 1, label: k('stateRunning'), color: p.okText, background: p.okSoft },
        { value: 0, label: k('stateStopped'), color: p.muted, background: p.soft },
        { value: 2, label: k('stateFault'), color: p.badText, background: p.badSoft },
      ],
      sampleValue: 1,
    }),
    row('runningPumps', 2, { format: 'text', sampleValue: '1 / 2' }),
    row('todayFlow', 3, { unit: 'm³', decimals: 0, sampleValue: 1250 }),
    row('todayRuntime', 4, { unit: k('hours'), decimals: 1, sampleValue: 18.2 }),
  ])
}

export function buildDailyPanel(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  const rows: Array<[string, string, string, number, number]> = [
    ['totalWater', 'm³', p.water, 0, 1250],
    ['pumpRuntime', k('hours'), p.ok, 1, 18.2],
    ['startCount', k('times'), p.warn, 0, 12],
    ['alarmCount', '', p.bad, 0, 3],
  ]
  const top = 52
  const boxHeight = rect.height - top - 12
  const rowHeight = Math.floor(boxHeight / rows.length)
  return section(
    p,
    'Daily summary',
    k('dailyTitle'),
    rect,
    [
      node(
        'DATETIME',
        'Summary date',
        { x: rect.width - 150, y: 12, width: 136, height: 28 },
        {
          format: 'DD/MM/YYYY',
          fontSize: 14,
          textColor: p.muted,
          textAlign: 'right',
        },
      ),
      node(
        'PANEL',
        'Summary box',
        { x: 12, y: top, width: rect.width - 24, height: rowHeight * rows.length },
        { background: 'transparent', borderColor: p.softBorder, borderWidth: 1, radius: 8 },
        rows.map(([key, unit, color, decimals, sampleValue], index) =>
          withSlots(
            node(
              'NUMERIC_VALUE',
              k(key),
              { x: 0, y: index * rowHeight, width: rect.width - 24, height: rowHeight },
              strict({
                layout: 'row',
                label: k(key),
                labelColor: p.text,
                labelFontSize: 14,
                unit,
                decimals,
                color,
                fontSize: 21,
                fontWeight: 800,
                monospace: false,
                divider: index < rows.length - 1,
                dividerColor: p.softBorder,
                sampleValue,
              }),
            ),
            { suffix: `Daily_${key[0].toUpperCase()}${key.slice(1)}`, label: k(key) },
          ),
        ),
      ),
    ],
    { headerExtra: '' },
  )
}

const FLOW_IN_SAMPLE = [41, 43.5, 42, 44.5, 43, 42.5, 44, 41.5, 43, 45.5, 42.5, 44, 43, 41.5, 44.5, 42.5, 43]
const FLOW_OUT_SAMPLE = [36.5, 38, 37, 39, 38.5, 37.5, 39.5, 37, 38.5, 40.5, 38, 39, 38.5, 36.5, 39.5, 37.5, 38]

export function buildTrendPanel(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  return section(p, 'Flow trend', k('trendTitle'), rect, [
    withSlots(
      node(
        'REALTIME_TREND',
        k('trendTitle'),
        { x: 12, y: 46, width: rect.width - 24, height: rect.height - 56 },
        {
          series: [
            { id: 'series_1', name: k('flowInSeries'), color: '#2563eb', lineWidth: 2 },
            { id: 'series_2', name: k('flowOutSeries'), color: '#16a34a', lineWidth: 2 },
          ],
          unit: 'm³/h',
          min: 0,
          max: 60,
          valueAxis: true,
          valueTicks: 7,
          timeTicks: 9,
          timeFormat: 'HH:mm',
          axisTitle: k('flowAxis'),
          showLegend: true,
          legendPosition: 'top',
          legendAlign: 'end',
          legendShowValue: false,
          textColor: p.text,
          gridColor: p.softBorder,
          maxPoints: 480,
          showStatus: false,
          sampleSeries: [FLOW_IN_SAMPLE, FLOW_OUT_SAMPLE],
          sampleIntervalMs: 30 * 60 * 1000,
        },
      ),
      { suffix: 'FT101', label: `FT-101 · ${k('flowInSeries')}`, property: 'value' },
      { suffix: 'FT201', label: `FT-201 · ${k('flowOutSeries')}`, property: 'value2' },
    ),
  ])
}

function listTable(p: ScadaPalette, name: string, rect: Rect, config: WidgetConfig): TemplateNode {
  return node('ALARM_LIST', name, rect, {
    showHeader: false,
    showTitle: false,
    headerBackground: p.soft,
    textColor: p.text,
    dividerColor: p.softBorder,
    fontSize: 13,
    ...config,
  })
}

export function buildAlarmPanel(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  const high = k('severityHigh')
  const medium = k('severityMedium')
  const low = k('severityLow')
  return section(
    p,
    'Active alarms',
    k('alarmTitle'),
    rect,
    [
      withSlots(
        listTable(
          p,
          k('alarmTitle'),
          { x: 12, y: 50, width: rect.width - 24, height: rect.height - 60 },
          {
            listKind: 'alarms',
            columns: [
              { key: 'time', label: k('colTime'), width: 78 },
              { key: 'source', label: k('colDevice'), width: 116 },
              { key: 'message', label: k('colDescription') },
              { key: 'level', label: k('colSeverity'), width: 92, align: 'center' },
            ],
            columnRules: {
              level: [
                { op: 'eq', value: high, color: p.badText, background: p.badSoft, bold: true },
                { op: 'eq', value: medium, color: p.warnText, background: p.warnSoft, bold: true },
                { op: 'eq', value: low, color: '#1d4ed8', background: '#dbeafe', bold: true },
              ],
            },
            sampleRows: [
              { time: '09:42:15', source: k('samplePump2'), message: k('sampleOverload'), level: high },
              { time: '09:31:10', source: k('cleanTankShort'), message: k('sampleHighLevel'), level: medium },
              { time: '08:15:03', source: 'PT-201', message: k('sampleLowPressure'), level: medium },
            ],
          },
        ),
        { suffix: SCADA_SLOTS.alarmList, label: k('alarmTitle'), property: 'rows' },
      ),
    ],
    {
      titleIcon: 'bell-ring',
      titleIconColor: p.bad,
      titleColor: p.bad,
      viewAll: { label: k('viewAll') },
      viewAllColor: p.accent,
    },
  )
}

export function buildEventPanel(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  return section(
    p,
    'Recent events',
    k('eventTitle'),
    rect,
    [
      withSlots(
        listTable(
          p,
          k('eventTitle'),
          { x: 12, y: 50, width: rect.width - 24, height: rect.height - 60 },
          {
            listKind: 'events',
            columns: [
              { key: 'time', label: k('colTime'), width: 80 },
              { key: 'event', label: k('colEvent'), width: 96 },
              { key: 'detail', label: k('colDetail') },
              { key: 'user', label: k('colUser'), width: 98 },
            ],
            sampleRows: [
              { time: '09:51:22', event: k('samplePump1'), detail: k('sampleStart'), user: 'Auto' },
              { time: '09:40:11', event: k('sampleMode'), detail: k('sampleToAuto'), user: 'operator' },
              { time: '08:15:03', event: k('samplePump2'), detail: k('sampleStop'), user: 'Auto' },
              { time: '08:10:45', event: k('sampleReset'), detail: k('sampleResetDetail'), user: 'operator' },
            ],
          },
        ),
        { suffix: SCADA_SLOTS.eventList, label: k('eventTitle'), property: 'rows' },
      ),
    ],
    { titleIcon: 'calendar-clock', titleIconColor: p.text, viewAll: { label: k('viewAll') }, viewAllColor: p.accent },
  )
}

/** One pump on its own: drawing plus its parameter card. */
export function buildPumpUnit(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  const name = t('designer.templates.scada.pumpName', { index: '01' })
  // One pump: the tag prefix names the pump itself (`P101_` + `Running`, `Speed`, …).
  return section(p, 'Pump unit', k('pumpUnitTitle'), rect, [
    withSlots(
      node(
        'ICON',
        name,
        { x: 16, y: 64, width: 250, height: 146 },
        {
          ...strict({
            display: '3d',
            sampleValue: 'running',
          }),
          ...{
            iconSet: 'lucide',
            icon: 'rotate-cw',
            iconStatusEnabled: true,
            iconStatusProperty: 'running',
            iconShowStatus: true,
            iconHideGraphic: false,
          },
        },
      ),
      { suffix: 'Running', label: `${name} · ${k('state')}` },
    ),
    pumpCard(t, p, 1, { x: 280, y: 74, width: rect.width - 296, height: 124 }, { running: true }, ''),
  ])
}

/** A clean water tank with its level and a high/low status readout. */
export function buildTankUnit(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  return section(p, 'Tank unit', k('tankUnitTitle'), rect, [
    withSlots(
      node(
        'ICON',
        k('cleanTank'),
        { x: Math.round((rect.width - 210) / 2), y: 54, width: 210, height: rect.height - 64 },
        {
          ...strict({
            appearance: '3d',
            shape: 'cylinder',
            label: k('cleanTank'),
            code: 'LT-201',
            unit: '%',
            min: 0,
            max: 100,
            showScale: true,
            sampleValue: 72,
          }),
          ...{
            iconSet: 'scada',
            symbol: 'cylindrical-tank',
            iconLevelProperty: 'value',
            iconLevelColorProperty: 'color',
            scadaLevelMin: 0,
            scadaLevelMax: 100,
            scadaLevelColor: '#38bdf8',
            iconShowValue: true,
          },
        },
      ),
      { suffix: 'Level', label: `${k('cleanTank')} · ${k('tankLevel')}` },
    ),
  ])
}

/* ------------------------------------------------------------- equipment */

/** Faceplate rows: a label, a framed value and its unit, reading the tag `suffix`. */
function faceplateRow(
  p: ScadaPalette,
  label: string,
  rect: Rect,
  suffix: string,
  slotLabel: string,
  config: WidgetConfig,
): TemplateNode {
  return withSlots(
    node(
      'NUMERIC_VALUE',
      label,
      rect,
      strict({
        layout: 'row',
        label,
        labelColor: p.muted,
        labelFontSize: 13,
        fontSize: 14,
        fontWeight: 700,
        textColor: p.text,
        valueBoxWidth: Math.round(rect.width * 0.46),
        valueBackground: p.soft,
        monospace: false,
        ...config,
      }),
    ),
    { suffix, label: slotLabel },
  )
}

/** Data-driven icon badge reading the tag `suffix`. */
function stateBadge(kind: string, name: string, rect: Rect, suffix: string, slotLabel: string, sample: string) {
  return withSlots(
    node(
      'ICON',
      `${name} state`,
      rect,
      strict({
        iconSet: 'lucide',
        icon: kind === 'valve' ? 'wind' : 'cog',
        iconStatusEnabled: true,
        iconStatusProperty: kind === 'valve' ? 'open' : 'running',
        iconShowStatus: true,
        iconHideGraphic: true,
        fontSize: 12,
        sampleValue: sample,
      }),
    ),
    { suffix, label: slotLabel },
  )
}

/**
 * Control valve faceplate: P&ID symbol colored by the open state, state
 * badge, position and mode. Inserted with prefix `XV101_` it reads
 * `XV101_Open`, `XV101_Position`, `XV101_Mode`.
 */
export function buildValveUnit(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  const name = k('valveName')
  const symbol = 'pid-valveax'
  const right = 150
  const rowWidth = rect.width - right - 16
  return section(p, 'Valve unit', k('valveUnitTitle'), rect, [
    withSlots(
      node(
        'ICON',
        name,
        { x: 18, y: 66, width: 116, height: 116 },
        {
          ...strict({
            display: 'symbol',
            symbols: { running: symbol, stopped: symbol, fault: symbol },
            runningColor: p.ok,
            stoppedColor: p.muted,
            sampleValue: 'open',
          }),
          ...{
            display: 'symbol',
            iconSet: 'lucide',
            icon: 'wind',
            iconStatusEnabled: true,
            iconStatusProperty: 'open',
            iconStatusActiveStates: ['open', 'opened', '1', 'true', 'on'],
            iconShowStatus: false,
            iconHideGraphic: false,
          },
        },
      ),
      { suffix: 'Open', label: `${name} · ${k('state')}` },
    ),
    text(
      'Valve tag',
      name,
      { x: 18, y: 186, width: 116, height: 24 },
      {
        fontSize: 14,
        fontWeight: 800,
        color: p.text,
        align: 'center',
      },
    ),
    stateBadge(
      'valve',
      name,
      { x: right, y: 66, width: rowWidth, height: 28 },
      'Open',
      `${name} · ${k('state')}`,
      'open',
    ),
    faceplateRow(
      p,
      k('position'),
      { x: right, y: 104, width: rowWidth, height: 30 },
      'Position',
      `${name} · ${k('position')}`,
      {
        unit: '%',
        decimals: 0,
        sampleValue: 65,
      },
    ),
    faceplateRow(p, k('mode'), { x: right, y: 142, width: rowWidth, height: 30 }, 'Mode', `${name} · ${k('mode')}`, {
      format: 'text',
      valueMap: [
        { value: 1, label: k('modeAuto'), color: p.okText, background: p.okSoft },
        { value: 0, label: k('modeManual'), color: p.warnText, background: p.warnSoft },
      ],
      sampleValue: 1,
    }),
  ])
}

/**
 * Motor faceplate: symbol colored by the running state, state badge, speed,
 * current, power and running hours (`M101_Running`, `M101_Speed`, …).
 */
export function buildMotorUnit(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  const name = k('motorName')
  const symbol = 'pid-motor'
  const right = 170
  const rowWidth = rect.width - right - 16
  const row = (key: string, suffix: string, y: number, config: WidgetConfig) =>
    faceplateRow(p, k(key), { x: right, y, width: rowWidth, height: 28 }, suffix, `${name} · ${k(key)}`, config)
  return section(p, 'Motor unit', k('motorUnitTitle'), rect, [
    withSlots(
      node(
        'ICON',
        name,
        { x: 18, y: 62, width: 136, height: 124 },
        {
          ...strict({
            display: 'symbol',
            symbols: { running: symbol, stopped: symbol, fault: symbol },
            runningColor: p.ok,
            stoppedColor: p.muted,
            sampleValue: 'running',
          }),
          ...{
            display: 'symbol',
            iconSet: 'lucide',
            icon: 'cog',
            iconStatusEnabled: true,
            iconStatusProperty: 'running',
            iconShowStatus: false,
            iconHideGraphic: false,
          },
        },
      ),
      { suffix: 'Running', label: `${name} · ${k('state')}` },
    ),
    text(
      'Motor tag',
      name,
      { x: 18, y: 190, width: 136, height: 24 },
      {
        fontSize: 14,
        fontWeight: 800,
        color: p.text,
        align: 'center',
      },
    ),
    stateBadge(
      'motor',
      name,
      { x: right, y: 58, width: rowWidth, height: 26 },
      'Running',
      `${name} · ${k('state')}`,
      'running',
    ),
    row('speed', 'Speed', 92, { unit: 'rpm', decimals: 0, sampleValue: 1480 }),
    row('current', 'Current', 124, { unit: 'A', decimals: 1, sampleValue: 18.6 }),
    row('power', 'Power', 156, { unit: 'kW', decimals: 1, sampleValue: 7.5 }),
    row('runHours', 'RunHours', 188, { unit: k('hours'), decimals: 0, sampleValue: 1260 }),
  ])
}

/**
 * Analog instrument (temperature, flow, pressure, …): a large reading and a
 * status row (`TT101_Value`, `TT101_Status`: 0 normal, 1 high, 2 low, 3 fault).
 */
export function buildInstrumentUnit(t: TFunction, p: ScadaPalette, rect: Rect): TemplateNode {
  const k = (key: string) => t(`designer.templates.scada.${key}`)
  const name = k('instrumentName')
  return section(p, 'Instrument unit', k('instrumentUnitTitle'), rect, [
    withSlots(
      node(
        'NUMERIC_VALUE',
        name,
        { x: 14, y: 54, width: rect.width - 28, height: rect.height - 108 },
        strict({
          layout: 'tile',
          label: name,
          icon: 'thermometer',
          iconSize: 30,
          iconColor: p.accent,
          labelFontSize: 14,
          unit: '°C',
          decimals: 1,
          fontSize: 32,
          fontWeight: 800,
          textColor: p.text,
          labelColor: p.text,
          unitColor: p.muted,
          background: p.soft,
          borderColor: p.softBorder,
          borderWidth: 1,
          radius: 10,
          sampleValue: 42.5,
        }),
      ),
      { suffix: 'Value', label: `${name} · ${k('measuredValue')}` },
    ),
    faceplateRow(
      p,
      k('instrumentStatus'),
      { x: 14, y: rect.height - 46, width: rect.width - 28, height: 32 },
      'Status',
      `${name} · ${k('instrumentStatus')}`,
      {
        format: 'text',
        valueMap: [
          { value: 0, label: k('statusNormal'), color: p.okText, background: p.okSoft },
          { value: 1, label: k('statusHigh'), color: p.badText, background: p.badSoft },
          { value: 2, label: k('statusLow'), color: p.warnText, background: p.warnSoft },
          { value: 3, label: k('stateFault'), color: p.badText, background: p.badSoft },
        ],
        sampleValue: 0,
      },
    ),
  ])
}

/* --------------------------------------------------------------- screens */

/** Inside a full screen the frame is placed by the screen layout, not stretched over its parent. */
function withoutLayoutItem(item: TemplateNode): TemplateNode {
  const config = { ...(item.config ?? {}) }
  delete config.layoutItem
  return { ...item, config }
}

/** Full "Hệ thống bơm & bồn nước" overview, drawn for 1680 × 945. */
export function buildScadaOverview(t: TFunction, p: ScadaPalette): TemplateNode {
  const { width, height } = SCADA_OVERVIEW_SIZE
  const left = SCADA_SIDEBAR_WIDTH + 12
  const contentWidth = width - left - 12
  const top = SCADA_HEADER_HEIGHT + 12
  const gap = 12
  const row1 = 368
  const row2 = 210
  const row3 = height - top - row1 - row2 - gap * 2 - 12
  const y2 = top + row1 + gap
  const y3 = y2 + row2 + gap
  const kpiWidth = Math.round(contentWidth * 0.392)
  const statusWidth = Math.round(contentWidth * 0.3)
  const dailyWidth = contentWidth - kpiWidth - statusWidth - gap * 2
  const trendWidth = Math.round(contentWidth * 0.41)
  const alarmWidth = Math.round(contentWidth * 0.292)
  const eventWidth = contentWidth - trendWidth - alarmWidth - gap * 2

  const sidebar = withoutLayoutItem(buildScadaSidebar(t, p, height - SCADA_HEADER_HEIGHT))
  sidebar.y = SCADA_HEADER_HEIGHT
  return node(
    'PANEL',
    t('designer.templates.items.pumpStationOverview.name'),
    { x: 0, y: 0, width, height },
    { background: p.page, borderColor: 'transparent', radius: 0 },
    [
      buildScadaHeader(t, p, width),
      sidebar,
      buildProcessPanel(t, p, { x: left, y: top, width: contentWidth, height: row1 }),
      buildKpiPanel(t, p, { x: left, y: y2, width: kpiWidth, height: row2 }),
      buildStatusPanel(t, p, { x: left + kpiWidth + gap, y: y2, width: statusWidth, height: row2 }),
      buildDailyPanel(t, p, { x: left + kpiWidth + statusWidth + gap * 2, y: y2, width: dailyWidth, height: row2 }),
      buildTrendPanel(t, p, { x: left, y: y3, width: trendWidth, height: row3 }),
      buildAlarmPanel(t, p, { x: left + trendWidth + gap, y: y3, width: alarmWidth, height: row3 }),
      buildEventPanel(t, p, { x: left + trendWidth + alarmWidth + gap * 2, y: y3, width: eventWidth, height: row3 }),
    ],
  )
}

/** App frame only: header, menu and an empty page area to design in. */
export function buildScadaShell(t: TFunction, p: ScadaPalette, size: { width: number; height: number }): TemplateNode {
  const sidebar = withoutLayoutItem(buildScadaSidebar(t, p, size.height - SCADA_HEADER_HEIGHT))
  sidebar.y = SCADA_HEADER_HEIGHT
  return node(
    'PANEL',
    t('designer.templates.items.scadaShell.name'),
    { x: 0, y: 0, ...size },
    { background: p.page, borderColor: 'transparent', radius: 0 },
    [buildScadaHeader(t, p, size.width), sidebar],
  )
}

/** Font-size keys scaled with a template (geometry is scaled separately). */
const FONT_KEYS = ['fontSize', 'titleFontSize', 'labelFontSize', 'iconSize', 'headerPadding'] as const

/**
 * Scales a template tree drawn at one size to another: positions and sizes
 * per axis, font sizes by the smaller factor (never below 70 %).
 */
export function scaleTemplateNode(root: TemplateNode, sx: number, sy: number): TemplateNode {
  if (sx === 1 && sy === 1) return root
  const fontScale = Math.max(0.7, Math.min(sx, sy))
  const visit = (item: TemplateNode): TemplateNode => {
    const config = { ...(item.config ?? {}) }
    for (const key of FONT_KEYS) {
      if (typeof config[key] === 'number') config[key] = Math.round((config[key] as number) * fontScale)
    }
    if (typeof config.valueBoxWidth === 'number') config.valueBoxWidth = Math.round(config.valueBoxWidth * sx)
    if (Array.isArray(config.columns)) {
      config.columns = (config.columns as Array<Record<string, unknown>>).map((column) =>
        typeof column.width === 'number' ? { ...column, width: Math.round(column.width * sx) } : column,
      )
    }
    return {
      ...item,
      x: item.x !== undefined ? Math.round(item.x * sx) : undefined,
      y: item.y !== undefined ? Math.round(item.y * sy) : undefined,
      width: item.width !== undefined ? Math.max(1, Math.round(item.width * sx)) : undefined,
      height: item.height !== undefined ? Math.max(1, Math.round(item.height * sy)) : undefined,
      config,
      children: item.children?.map(visit),
    }
  }
  return visit(root)
}
