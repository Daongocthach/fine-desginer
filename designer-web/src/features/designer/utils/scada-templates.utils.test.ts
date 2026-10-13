import { RETIRED_EQUIPMENT_TYPES } from '@/features/widgets/utils/retired-equipment.utils'
import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import { LAYOUT_TEMPLATES, layoutTemplateSize } from '../constants/layout-templates.constants'
import { buildLayoutTemplate } from './layout-templates.utils'

const DATA_TYPES = new Set(['NUMERIC_VALUE', 'INDICATOR'])

describe('SCADA templates', () => {
  it('uses separate circle and numeric widgets for both alarm counters', () => {
    const { widgets } = buildLayoutTemplate('pumpStationOverview', i18n.t, { width: 1680, height: 945 }, 'light')
    for (const name of ['Header alarm counter', 'Sidebar alarm counter']) {
      const group = widgets.find((widget) => widget.name === name)!
      expect(group.type).toBe('GROUP')
      expect(widgets.filter((widget) => widget.parentWidgetId === group.id).map((widget) => widget.type)).toEqual([
        'ELLIPSE',
        'NUMERIC_VALUE',
      ])
    }
    for (const widget of widgets) expect(widget.config).not.toHaveProperty('sampleBadge')
  })

  it('builds every header connection from an editable panel, circle and text widget', () => {
    const { widgets } = buildLayoutTemplate('appHeader', i18n.t, { width: 1680, height: 76 }, 'dark')
    for (const key of ['plc', 'opcua', 'database']) {
      const name = i18n.t(`designer.templates.scada.conn.${key}`)
      const panel = widgets.find((widget) => widget.name === name)!
      expect(panel.type).toBe('PANEL')
      expect(panel.config.background).toBeTruthy()
      expect(panel.config.shadowSize).toBe('sm')
      const children = widgets.filter((widget) => widget.parentWidgetId === panel.id)
      expect(children.map((widget) => widget.type)).toEqual(['ELLIPSE', 'TEXT'])
      const circle = children[0]
      expect(circle.width).toBe(circle.height)
      expect(circle.config.fill).toBeTruthy()
      expect(circle.config.shadowSize).toBe('md')
    }
    expect(widgets.some((widget) => widget.type === 'INDICATOR')).toBe(false)
  })

  it.each(['appHeader', 'pumpStationOverview', 'scadaShell'] as const)('%s uses the Finepro logo image', (key) => {
    const { widgets } = buildLayoutTemplate(key, i18n.t, layoutTemplateSize(key, { width: 1680, height: 945 }), 'light')
    const logo = widgets.find((widget) => widget.name === 'Finepro logo')!
    expect(logo.type).toBe('IMAGE')
    expect(logo.config.src).toBe('/images/finepro-automation-logo-dark.png')
    expect(logo.config.objectFit).toBe('contain')
    expect(widgets.some((widget) => widget.name === 'Brand')).toBe(false)
  })

  it.each([
    [1680, 945],
    [1280, 720],
    [1920, 1080],
  ])('lays the pump station overview out inside a %s × %s screen', (width, height) => {
    const size = layoutTemplateSize('pumpStationOverview', { width, height })
    const { widgets } = buildLayoutTemplate('pumpStationOverview', i18n.t, size, 'light')
    expect(widgets.length).toBeGreaterThan(60)
    for (const widget of widgets) {
      expect(widget.x).toBeGreaterThanOrEqual(0)
      expect(widget.y).toBeGreaterThanOrEqual(0)
      expect(widget.x + widget.width).toBeLessThanOrEqual(width)
      expect(widget.y + widget.height).toBeLessThanOrEqual(height)
    }
  })

  it.each(LAYOUT_TEMPLATES.map((template) => template.key))(
    '%s never stores values as data: dynamic widgets are strict and only carry sample values',
    (key) => {
      for (const theme of ['light', 'dark'] as const) {
        const size = layoutTemplateSize(key, { width: 1680, height: 945 })
        const { widgets } = buildLayoutTemplate(key, i18n.t, size, theme)
        for (const widget of widgets) {
          expect(RETIRED_EQUIPMENT_TYPES).not.toContain(widget.type)
          if (
            DATA_TYPES.has(widget.type) ||
            widget.config.iconLevelProperty ||
            (widget.config.iconStatusEnabled && widget.config.strictData)
          ) {
            expect(widget.config.strictData, `${key}/${widget.name}`).toBe(true)
            expect(widget.config).not.toHaveProperty('value')
            expect(widget.config).not.toHaveProperty('state')
          }
          if (widget.type === 'ALARM_LIST') {
            expect(widget.config).not.toHaveProperty('rows')
            expect(Array.isArray(widget.config.sampleRows)).toBe(true)
          }
          if (widget.type === 'NAVIGATION_BUTTON' || widget.type === 'ICON') {
            expect(widget.config).not.toHaveProperty('badge')
          }
        }
      }
    },
  )

  it('keeps the menu below the header and the active item first', () => {
    const { widgets } = buildLayoutTemplate('pumpStationOverview', i18n.t, { width: 1680, height: 945 }, 'light')
    const header = widgets.find((widget) => widget.name === 'App header')!
    const sidebar = widgets.find((widget) => widget.name === 'Sidebar')!
    expect(sidebar.y).toBe(header.y + header.height)
    const items = widgets.filter((widget) => widget.type === 'NAVIGATION_BUTTON')
    expect(items).toHaveLength(7)
    expect(items[0].config.active).toBe(true)
    expect(items.slice(1).every((item) => item.config.active === false)).toBe(true)
  })
})
