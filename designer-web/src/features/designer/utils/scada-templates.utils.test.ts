import { RETIRED_EQUIPMENT_TYPES } from '@/features/widgets/utils/retired-equipment.utils'
import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import { LAYOUT_TEMPLATES, layoutTemplateSize } from '../constants/layout-templates.constants'
import { buildLayoutTemplate } from './layout-templates.utils'

const DATA_TYPES = new Set(['NUMERIC_VALUE', 'INDICATOR'])

describe('SCADA templates', () => {
  it('uses separate circle and numeric widgets for the sidebar alarm counter', () => {
    const { widgets } = buildLayoutTemplate('leftSidebar', i18n.t, { width: 1680, height: 945 }, 'light')
    const group = widgets.find((widget) => widget.name === 'Sidebar alarm counter')!
    expect(group.type).toBe('GROUP')
    expect(widgets.filter((widget) => widget.parentWidgetId === group.id).map((widget) => widget.type)).toEqual([
      'ELLIPSE',
      'NUMERIC_VALUE',
    ])
    for (const widget of widgets) expect(widget.config).not.toHaveProperty('sampleBadge')
  })

  it('has no connection cards or alarm bell in the header', () => {
    const { widgets } = buildLayoutTemplate('appHeader', i18n.t, { width: 1680, height: 76 }, 'dark')
    expect(widgets.some((widget) => widget.type === 'ELLIPSE')).toBe(false)
    expect(widgets.some((widget) => widget.config.icon === 'bell')).toBe(false)
    expect(widgets.some((widget) => widget.name === 'Header alarm counter')).toBe(false)
  })

  it('uses the Finepro logo image in the header', () => {
    const { widgets } = buildLayoutTemplate('appHeader', i18n.t, { width: 1680, height: 76 }, 'light')
    const logo = widgets.find((widget) => widget.name === 'Finepro logo')!
    expect(logo.type).toBe('IMAGE')
    expect(logo.config.src).toBe('/images/finepro-automation-logo-dark.png')
    expect(logo.config.objectFit).toBe('contain')
    expect(widgets.some((widget) => widget.name === 'Brand')).toBe(false)
  })

  it.each([
    [1680, true],
    [900, true],
    [360, false],
  ])('puts the language selector before the clock at %s px (label: %s)', (width, labelled) => {
    const { widgets } = buildLayoutTemplate('appHeader', i18n.t, { width, height: 76 }, 'dark')
    const selector = widgets.find((widget) => widget.type === 'LANGUAGE_SELECTOR')!
    expect(selector).toBeDefined()
    expect(selector.config.layoutItem).toMatchObject({ anchorX: 'right' })
    expect(widgets.some((widget) => widget.name === 'Language label')).toBe(labelled)
    const clock = widgets.find((widget) => widget.name === 'Clock')
    if (clock) expect(selector.x + selector.width).toBeLessThanOrEqual(clock.x)
    const title = widgets.find((widget) => widget.name === 'Title')!
    expect(title.x + title.width).toBeLessThanOrEqual(selector.x)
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

  it('keeps the active menu item first', () => {
    const { widgets } = buildLayoutTemplate('leftSidebar', i18n.t, { width: 1680, height: 945 }, 'light')
    const items = widgets.filter((widget) => widget.type === 'NAVIGATION_BUTTON')
    expect(items).toHaveLength(7)
    expect(items[0].config.active).toBe(true)
    expect(items.slice(1).every((item) => item.config.active === false)).toBe(true)
  })
})
