import { describe, expect, it } from 'vitest'
import { SCADA_TANK_BODIES } from '../constants/scada-tank-body.constants'
import {
  isTankBodyLiquidOn,
  readTankLiquid,
  tankBodyGeometry,
  tankLevelText,
  tankScaleTicks,
} from './scada-tank-body.utils'
import { supportsScadaLevel } from './scada-tank-level.utils'
import { scadaSymbol } from './scada-symbols.utils'

describe('tank body geometry', () => {
  it('has a known symbol and a closed outline for every body', () => {
    for (const [id, body] of Object.entries(SCADA_TANK_BODIES)) {
      const symbol = scadaSymbol(id)
      expect(symbol, id).toBeDefined()
      const geometry = tankBodyGeometry(body, symbol!.width, symbol!.height)
      expect(geometry.path.endsWith('Z')).toBe(true)
      expect(geometry.bottom).toBeGreaterThan(geometry.top)
      expect(geometry.right).toBeGreaterThan(geometry.left)
    }
  })

  it('scales the outline to the viewBox of the drawing', () => {
    const geometry = tankBodyGeometry(SCADA_TANK_BODIES['template-water-tank'], 280, 370)
    expect(geometry.left).toBeCloseTo(64.12)
    expect(geometry.top).toBeCloseTo(75.85)
  })

  it('gives a level to the template tanks only', () => {
    expect(supportsScadaLevel('template-water-tank')).toBe(true)
    expect(supportsScadaLevel('template-raw-water-basin')).toBe(true)
    expect(supportsScadaLevel('template-motor-pump')).toBe(false)
  })
})

describe('tank liquid settings', () => {
  it('fills the body by default and lets it be turned off', () => {
    expect(isTankBodyLiquidOn({ iconSet: 'scada', symbol: 'template-water-tank', scadaLevel: 40 })).toBe(true)
    expect(
      isTankBodyLiquidOn({ iconSet: 'scada', symbol: 'template-water-tank', scadaLevel: 40, scadaLevelBody: false }),
    ).toBe(false)
    expect(isTankBodyLiquidOn({ iconSet: 'scada', symbol: 'template-water-tank' })).toBe(false)
    expect(isTankBodyLiquidOn({ iconSet: 'scada', symbol: 'template-motor-pump', scadaLevel: 40 })).toBe(false)
  })

  it('maps the value on min–max and recolors above high / below low', () => {
    const base = {
      symbol: 'template-water-tank',
      scadaLevelMin: 0,
      scadaLevelMax: 5,
      scadaLevelHigh: 4.5,
      scadaLevelLow: 1,
    }
    expect(readTankLiquid({ ...base, scadaLevel: 2.5 })).toMatchObject({ fraction: 0.5, status: 'normal' })
    expect(readTankLiquid({ ...base, scadaLevel: 4.8 })).toMatchObject({ status: 'high', color: '#ef4444' })
    expect(readTankLiquid({ ...base, scadaLevel: 0.5, scadaLevelLowColor: '#123456' })).toMatchObject({
      status: 'low',
      color: '#123456',
    })
    expect(readTankLiquid({ ...base, scadaLevel: 2 }).highFraction).toBeCloseTo(0.9)
  })

  it('formats the badge and the scale', () => {
    const value = readTankLiquid({
      scadaLevel: 2.345,
      scadaLevelMax: 5,
      scadaLevelDisplay: 'value',
      scadaLevelUnit: 'm',
    })
    expect(tankLevelText(value, 'en')).toBe('2.35 m')
    const percent = readTankLiquid({ scadaLevel: 2.5, scadaLevelMax: 5, scadaLevelDisplay: 'percent' })
    expect(tankLevelText(percent, 'en')).toBe('50 %')
    expect(tankLevelText(readTankLiquid({ scadaLevelDisplay: 'value' }), 'en')).toBe('—')
    expect(tankScaleTicks(readTankLiquid({ scadaLevelMax: 5 }), 'en').map((tick) => tick.label)).toEqual([
      '0',
      '1.25',
      '2.5',
      '3.75',
      '5',
    ])
  })
})
