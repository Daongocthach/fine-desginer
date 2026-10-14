import type { TFunction } from 'i18next'
import type { WidgetConfig } from '@/features/widgets/types'
import type { LayoutTemplateTheme } from '../constants/layout-templates.constants'
import type { TemplateNode, TemplateNodeSlot } from './template-nodes.utils'

/**
 * SCADA template kit: the navy app frame — header (with the language
 * selector) and the left/right menu. Every piece is built from regular widgets with
 * absolute positions (relative to its parent), so after insertion each part can
 * be moved, resized, restyled and bound on its own.
 *
 * Values are never stored as data: dynamic widgets use `strictData` and only
 * carry `sampleValue`/`sampleRows`/`sampleSeries`, which the designer and the
 * previews show with a "sample" marker and the runtime ignores.
 */

export const SCADA_HEADER_HEIGHT = 76
export const SCADA_SIDEBAR_WIDTH = 188

export interface ScadaPalette {
  chrome: string
  chromeBorder: string
  chromeText: string
  chromeMuted: string
  accent: string
}

export function scadaPalette(theme: LayoutTemplateTheme): ScadaPalette {
  const shared = { accent: '#2185ed', chromeText: '#ffffff' }
  return theme === 'dark'
    ? {
        ...shared,
        chrome: 'linear-gradient(180deg, #0b1c33 0%, #071427 100%)',
        chromeBorder: '#1b3150',
        chromeMuted: '#9fb3cc',
      }
    : {
        ...shared,
        chrome: 'linear-gradient(180deg, #102b4c 0%, #0b1f3a 100%)',
        chromeBorder: '#1c3a60',
        chromeMuted: '#b4c6dc',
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

const strict = (config: WidgetConfig): WidgetConfig => ({ strictData: true, ...config })

/** `item` reading the tags of `slots` once the template is inserted with a tag prefix. */
function withSlots(item: TemplateNode, ...slots: TemplateNodeSlot[]): TemplateNode {
  return { ...item, slots: [...(item.slots ?? []), ...slots] }
}

/** Slot names shared by the templates, so sections of one screen bind the same tags. */
export const SCADA_SLOTS = {
  activeAlarms: 'Alarm_ActiveCount',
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
  // The language selector takes the place of the bell: it is reserved first (as icon + label,
  // or icon only when narrow), then the operator and the clock keep what still fits.
  const languageOwn = [14 + 104, 14 + 44].find((own) => own <= room)
  if (languageOwn !== undefined) room -= languageOwn
  const userFull = take(176)
  const userX = userFull ?? take(44)
  const clockX = take(14 + 118)
  const languageX = languageOwn !== undefined ? (cursor -= languageOwn) : undefined
  const languageLabel = languageOwn === 14 + 104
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
  if (languageX !== undefined) {
    children.push(
      divider('Language divider', languageX + 6),
      node(
        'LANGUAGE_SELECTOR',
        k('language'),
        languageLabel
          ? { x: languageX + 44, y: 8, width: 44, height: 40 }
          : { x: languageX + 14, y: 16, width: 44, height: 44 },
        { color: p.chromeText, iconSize: languageLabel ? 26 : 24, ...anchorRight },
      ),
    )
    if (languageLabel)
      children.push(
        text(
          'Language label',
          k('language'),
          { x: languageX + 14, y: 48, width: 104, height: 18 },
          { fontSize: 13, color: p.chromeMuted, fontWeight: 600, align: 'center', ...anchorRight },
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
