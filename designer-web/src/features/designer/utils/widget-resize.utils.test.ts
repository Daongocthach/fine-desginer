import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import { ALL_RESIZE_HANDLES, widgetResizeRules } from './widget-resize.utils'

const base = { type: 'ICON', width: 200, height: 100 }
const rules = (config: DesignerWidget['config'], overrides: Partial<typeof base> = {}) =>
  widgetResizeRules({ ...base, ...overrides, config })

describe('widgetResizeRules', () => {
  it('leaves every other widget, and symbols saved before resize modes, free', () => {
    expect(rules({ iconSet: 'lucide', icon: 'activity' }).handles).toEqual(ALL_RESIZE_HANDLES)
    expect(rules({ iconSet: 'scada', symbol: 'template-motor-pump' }).handles).toEqual(ALL_RESIZE_HANDLES)
    expect(rules({ iconSet: 'scada', symbol: 'template-valve' })).toEqual({ handles: ALL_RESIZE_HANDLES })
    expect(widgetResizeRules({ type: 'TEXT', width: 10, height: 10, config: {} }).handles).toEqual(ALL_RESIZE_HANDLES)
    expect(rules({ iconSet: 'scada', symbol: 'template-motor-pump', scadaResizeMode: 'free' }).handles).toEqual(
      ALL_RESIZE_HANDLES,
    )
  })

  it('keeps the proportions of the frame with the corner handles only', () => {
    const result = rules({ iconSet: 'scada', symbol: 'template-motor-pump', scadaResizeMode: 'keepRatio' })
    expect(result.handles).toEqual(['nw', 'ne', 'se', 'sw'])
    expect(result.aspectRatio).toBe(2)
  })

  it('does not restrict a symbol saved with the retired stretch mode', () => {
    expect(rules({ iconSet: 'scada', symbol: 'template-motor-pump', scadaResizeMode: 'stretch' }).handles).toEqual(
      ALL_RESIZE_HANDLES,
    )
  })
})
