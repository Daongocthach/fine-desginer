import { describe, expect, it } from 'vitest'
import { enableScadaStretch, replaceScadaSymbol, scadaInsertDefaults } from './scada-defaults.utils'
import { isStretchSymbol } from './scada-stretch.utils'

const frame = { x: 40, y: 60, width: 120, height: 120 }

describe('inserting SCADA symbols', () => {
  it('inserts a pipe with smart resize, a fixed thickness and a short side that fits it', () => {
    const { size, config } = scadaInsertDefaults('horizontal-pipe')
    expect(config).toMatchObject({ scadaResizeMode: 'stretch', pipeThickness: 29, pipeCapSize: 40 })
    expect(size).toEqual({ width: 120, height: 40 })
    expect(scadaInsertDefaults('vertical-pipe').size).toEqual({ width: 40, height: 120 })
  })

  it('inserts other multi-color devices with proportional resize and P&ID symbols as before', () => {
    expect(scadaInsertDefaults('centrifugal-pump')).toEqual({
      size: { width: 120, height: 120 },
      config: { iconSet: 'scada', symbol: 'centrifugal-pump', scadaResizeMode: 'keepRatio' },
    })
    expect(scadaInsertDefaults('pid-valveax').config).toEqual({ iconSet: 'scada', symbol: 'pid-valveax' })
  })
})

describe('turning smart resize on', () => {
  it('keeps the way the symbol is drawn: thickness and connectors from its scale, length untouched', () => {
    const result = enableScadaStretch({ ...frame, config: { iconSet: 'scada', symbol: 'horizontal-pipe' } })!
    expect(result.config).toMatchObject({ scadaResizeMode: 'stretch', pipeThickness: 43.2, pipeCapSize: 60 })
    expect(result.frame.width).toBe(120)
    expect(result.frame.height).toBe(60)
    // The pipe stays centered where it was.
    expect(result.frame.y).toBe(90)
    expect(enableScadaStretch({ ...frame, config: { iconSet: 'scada', symbol: 'centrifugal-pump' } })).toBeNull()
  })
})

describe('replacing the symbol of a widget', () => {
  const colored = {
    iconSet: 'scada',
    symbol: 'horizontal-pipe',
    scadaResizeMode: 'stretch',
    pipeThickness: 20,
    pipeCapSize: 28,
    scadaColorPrimary: '#2563eb',
    scadaColorSecondary: '#f59e0b',
    scadaColorOutline: '#111827',
  }

  it('keeps colors, thickness and length when a pipe becomes a longer pipe, also across directions', () => {
    const widget = { x: 100, y: 100, width: 300, height: 28, config: colored }
    const same = replaceScadaSymbol(widget, 'long-horizontal-pipe')
    expect(same.config).toMatchObject({ ...colored, symbol: 'long-horizontal-pipe' })
    expect(same.frame).toEqual({ x: 100, y: 100, width: 300, height: 28 })

    const turned = replaceScadaSymbol(widget, 'vertical-pipe')
    expect(isStretchSymbol(turned.config)).toBe(true)
    expect(turned.frame).toEqual({ x: 236, y: -36, width: 28, height: 300 })
    expect(turned.config).toMatchObject({ pipeThickness: 20, scadaColorPrimary: '#2563eb' })
  })

  it('drops what the new symbol does not support: pipe settings and unknown zones', () => {
    const widget = { x: 100, y: 100, width: 300, height: 28, config: colored }
    // The leak sensor only has a primary zone.
    const sensor = replaceScadaSymbol(widget, 'leak-sensor')
    expect(sensor.config.scadaColorPrimary).toBe('#2563eb')
    expect(sensor.config.scadaColorSecondary).toBeUndefined()
    expect(sensor.config.scadaColorOutline).toBeUndefined()
    expect(sensor.config.pipeThickness).toBeUndefined()
    expect(sensor.config.scadaResizeMode).toBe('keepRatio')
    // Height follows the new proportions at the same width.
    expect(sensor.frame).toMatchObject({ x: 100, y: 100, width: 300, height: 300 })
    // One-color P&ID symbols have no zones at all.
    const pid = replaceScadaSymbol(widget, 'pid-valveax')
    expect(Object.keys(pid.config).filter((key) => key.startsWith('scadaColor'))).toEqual([])
  })

  it('does not turn smart resize on by itself when a device becomes a pipe', () => {
    const widget = { ...frame, config: { iconSet: 'scada', symbol: 'centrifugal-pump', scadaResizeMode: 'free' } }
    const result = replaceScadaSymbol(widget, 'horizontal-pipe')
    expect(result.config.scadaResizeMode).toBe('free')
    expect(isStretchSymbol(result.config)).toBe(false)
  })
})
