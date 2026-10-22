import { describe, expect, it } from 'vitest'
import { replaceScadaSymbol, scadaInsertDefaults } from './scada-defaults.utils'

describe('inserting SCADA symbols', () => {
  it('inserts other symbols with free resize, so a side handle changes one dimension only', () => {
    // 360×210 drawing: the height keeps its proportions at the default width.
    expect(scadaInsertDefaults('template-motor-pump')).toEqual({
      size: { width: 120, height: 70 },
      config: { iconSet: 'scada', symbol: 'template-motor-pump' },
    })
  })

  it('inserts a tank with its level on, ready to bind', () => {
    expect(scadaInsertDefaults('template-water-tank')).toEqual({
      size: { width: 120, height: 159 },
      config: {
        iconSet: 'scada',
        symbol: 'template-water-tank',
        scadaLevel: 50,
        scadaLevelMin: 0,
        scadaLevelMax: 100,
        scadaLevelBody: true,
      },
    })
  })
})

describe('replacing the symbol of a widget', () => {
  const colored = {
    iconSet: 'scada',
    symbol: 'template-motor-pump',
    scadaColorPrimary: '#2563eb',
    scadaColorSecondary: '#f59e0b',
    scadaColorOutline: '#111827',
  }

  it('drops the zones the new symbol does not support', () => {
    const widget = { x: 100, y: 100, width: 300, height: 175, config: colored }
    // The valve has a primary and a secondary zone, no outline.
    const valve = replaceScadaSymbol(widget, 'template-valve')
    expect(valve.config).toMatchObject({ symbol: 'template-valve', scadaColorPrimary: '#2563eb' })
    expect(valve.config.scadaColorSecondary).toBe('#f59e0b')
    expect(valve.config.scadaColorOutline).toBeUndefined()
    // Height follows the new proportions (240×200) at the same width.
    expect(valve.frame).toEqual({ x: 100, y: 100, width: 300, height: 250 })
    // A symbol without zones keeps no zone color at all.
    const unknown = replaceScadaSymbol(widget, 'no-such-symbol')
    expect(Object.keys(unknown.config).filter((key) => key.startsWith('scadaColor'))).toEqual([])
  })
})
