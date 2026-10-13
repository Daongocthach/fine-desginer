import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/render'
import {
  ALL_WIDGET_TYPES,
  ALL_WIDGET_TYPES_WIDGETS,
  SNAPSHOT_EXCLUDED_KEYS,
} from '@/test/fixtures/all-widget-types.screen'
import { WidgetRenderer } from './WidgetRenderer'
import { getWidgetComponent, widgetRegistry } from './widget-registry'

/**
 * Baseline DOM of every widget type before the widget catalog work (P0-02). Normalizing a
 * legacy type to its canonical type + variant must keep these snapshots unchanged, except
 * for the visual changes listed in the catalog report.
 */
const FIXED_NOW = new Date('2026-10-13T08:30:00Z')

describe('widget type snapshots', () => {
  const previousTimeZone = process.env.TZ
  beforeAll(() => {
    // Clocks and sample charts read the current time in the local time zone.
    process.env.TZ = 'UTC'
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(FIXED_NOW)
  })
  afterAll(() => {
    vi.useRealTimers()
    if (previousTimeZone === undefined) delete process.env.TZ
    else process.env.TZ = previousTimeZone
  })

  it('covers every type of the widget registry', () => {
    const registered = Object.keys(widgetRegistry).filter((type) => type === type.toUpperCase())
    expect(registered.filter((type) => !ALL_WIDGET_TYPES.includes(type))).toEqual([])
  })

  for (const widget of ALL_WIDGET_TYPES_WIDGETS) {
    if (SNAPSHOT_EXCLUDED_KEYS.includes(widget.name ?? '')) continue
    it(`renders ${widget.name}`, () => {
      // An unregistered type renders an empty frame instead of a widget.
      expect(getWidgetComponent(widget.type)).toBeDefined()
      // POPUP is saved hidden; show it so its frame is part of the baseline.
      const shown = widget.visible === false ? { ...widget, visible: true } : widget
      const { container } = renderWithProviders(<WidgetRenderer widget={shown} />)
      expect(container.innerHTML).not.toBe('')
      expect(container.innerHTML).toMatchSnapshot()
    })
  }
})
