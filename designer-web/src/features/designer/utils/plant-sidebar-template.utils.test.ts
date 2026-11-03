import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import { buildLayoutTemplate } from './layout-templates.utils'

describe('plant sidebar dark template', () => {
  it.each([
    [1680, 945],
    [900, 600],
    [600, 480],
  ])('fits a %s × %s screen with a blank dark content area', (width, height) => {
    const { widgets } = buildLayoutTemplate('plantSidebarDark', i18n.t, { width, height }, 'light')
    const root = widgets.find((widget) => !widget.parentWidgetId)!
    expect(root).toMatchObject({ width, height, config: { background: '#0b121b' } })
    expect(widgets.some((widget) => widget.config.layoutTemplateKey === 'appHeader')).toBe(false)
    for (const widget of widgets) {
      expect(widget.x).toBeGreaterThanOrEqual(0)
      expect(widget.y).toBeGreaterThanOrEqual(0)
      expect(widget.x + widget.width).toBeLessThanOrEqual(width)
      expect(widget.y + widget.height).toBeLessThanOrEqual(height)
      if (widget.id !== root.id) expect(widget.x + widget.width).toBeLessThanOrEqual(216)
    }
    const menu = widgets.filter((widget) => widget.type === 'NAVIGATION_BUTTON')
    expect(menu).toHaveLength(7)
    expect(menu.filter((widget) => widget.config.active).map((widget) => widget.name)).toEqual(['Plant menu workshop9'])
    expect(menu.every((widget) => !widget.config.targetScreenId && !widget.actions?.length)).toBe(true)
    const workshop = menu.find((widget) => widget.name === 'Plant menu workshop9')!
    const child = menu.find((widget) => widget.name === 'Plant menu aluminium')!
    expect(child.x).toBeGreaterThan(workshop.x)
    expect(widgets.find((widget) => widget.name === 'Selected menu accent')?.config.background).toBe('#f58220')
  })

  it('keeps the footer inside the sidebar and uses a local logo asset', () => {
    const { widgets } = buildLayoutTemplate('plantSidebarDark', i18n.t, { width: 1680, height: 945 })
    const footer = widgets.find((widget) => widget.name === 'Sample account and connections')!
    expect(footer.y + footer.height).toBe(933)
    expect(widgets.find((widget) => widget.name === 'Finepro logo')?.config.src).toBe(
      '/images/finepro-automation-logo-dark.png',
    )
    expect(widgets.find((widget) => widget.name === 'Sign out placeholder')?.actions).toEqual([])
  })
})

describe('plant sidebar light template', () => {
  it.each(['light', 'dark'] as const)('keeps the light palette when inserted with %s gallery theme', (theme) => {
    const size = { width: 1680, height: 945 }
    const light = buildLayoutTemplate('plantSidebarLight', i18n.t, size, theme).widgets
    const dark = buildLayoutTemplate('plantSidebarDark', i18n.t, size, theme).widgets
    expect(
      light.map(({ type, x, y, width, height, parentWidgetId }) => ({ type, x, y, width, height, parentWidgetId })),
    ).toEqual(
      dark.map(({ type, x, y, width, height, parentWidgetId }) => ({ type, x, y, width, height, parentWidgetId })),
    )
    expect(light.find((widget) => !widget.parentWidgetId)?.config.background).toBe('#f8fafc')
    expect(light.find((widget) => widget.name === 'Plant navigation sidebar')?.config.background).toBe('#ffffff')
    expect(light.find((widget) => widget.name === 'Finepro logo')?.config.src).toBe(
      '/images/finepro-automation-logo-light.png',
    )
    const selected = light.find((widget) => widget.name === 'Plant menu workshop9')!
    expect(selected.config).toMatchObject({ active: true, activeBackground: '#eef2f6', activeTextColor: '#172433' })
    expect(light.find((widget) => widget.name === 'Selected menu accent')?.config.background).toBe('#f58220')
  })
})
