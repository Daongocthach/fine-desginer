import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { ALL_RESIZE_HANDLES, widgetResizeRules } from './widget-resize.utils'

const base = { type: 'ICON', width: 200, height: 100 }
const rules = (config: DesignerWidget['config'], overrides: Partial<typeof base> = {}) =>
  widgetResizeRules({ ...base, ...overrides, config })

describe('widgetResizeRules', () => {
  it('leaves every other widget, and symbols saved before resize modes, free', () => {
    expect(rules({ iconSet: 'lucide', icon: 'activity' }).handles).toEqual(ALL_RESIZE_HANDLES)
    expect(rules({ iconSet: 'scada', symbol: 'centrifugal-pump' }).handles).toEqual(ALL_RESIZE_HANDLES)
    expect(rules({ iconSet: 'scada', symbol: 'horizontal-pipe' })).toEqual({ handles: ALL_RESIZE_HANDLES })
    expect(widgetResizeRules({ type: 'TEXT', width: 10, height: 10, config: {} }).handles).toEqual(ALL_RESIZE_HANDLES)
    expect(rules({ iconSet: 'scada', symbol: 'centrifugal-pump', scadaResizeMode: 'free' }).handles).toEqual(
      ALL_RESIZE_HANDLES,
    )
  })

  it('shows only the two end handles of a horizontal pipe and the top/bottom handles of a vertical one', () => {
    const horizontal = rules({
      iconSet: 'scada',
      symbol: 'horizontal-pipe',
      scadaResizeMode: 'stretch',
      pipeThickness: 20,
    })
    expect(horizontal.handles).toEqual(['w', 'e'])
    expect(horizontal.pipe?.minLength).toBeGreaterThan(8)
    expect(
      rules({ iconSet: 'scada', symbol: 'long-vertical-pipe', scadaResizeMode: 'stretch', pipeThickness: 20 }).handles,
    ).toEqual(['n', 's'])
  })

  it('keeps the proportions of the frame with the corner handles only', () => {
    const result = rules({ iconSet: 'scada', symbol: 'centrifugal-pump', scadaResizeMode: 'keepRatio' })
    expect(result.handles).toEqual(['nw', 'ne', 'se', 'sw'])
    expect(result.aspectRatio).toBe(2)
  })

  it('does not restrict a symbol that cannot be stretched even when the mode says so', () => {
    expect(rules({ iconSet: 'scada', symbol: 'centrifugal-pump', scadaResizeMode: 'stretch' }).handles).toEqual(
      ALL_RESIZE_HANDLES,
    )
  })
})
