import { describe, expect, it } from 'vitest'
import { SCADA_STRETCH_SPECS } from '../constants/scada-stretch.constants'
import { SCADA_SYMBOLS } from '../constants/scada-symbols.constants'
import {
  isStretchSymbol,
  pipeFrameForGeometry,
  planScadaStretch,
  resolvePipeGeometry,
  scadaStretchSpec,
} from './scada-stretch.utils'
import { parseScadaSvg } from './scada-svg.utils'

const RAW = import.meta.glob<string>(
  ['../../../assets/scada-symbols/*.svg', '!../../../assets/scada-symbols/pid-*.svg'],
  { query: '?raw', import: 'default', eager: true },
)
const sourceOf = (id: string) => RAW[`../../../assets/scada-symbols/${id}.svg`]

describe('stretch specs match the bundled SVG files', () => {
  for (const [id, spec] of Object.entries(SCADA_STRETCH_SPECS)) {
    it(`${id}: pieces cover the long axis without gaps`, () => {
      const root = parseScadaSvg(sourceOf(id))!
      const [, , width, height] = root.getAttribute('viewBox')!.split(/\s+/).map(Number)
      expect(spec.axisLength).toBe(spec.orientation === 'horizontal' ? width : height)
      expect(SCADA_SYMBOLS.find((symbol) => symbol.id === id)?.style).not.toBe('pid')
      let position = 0
      for (const segment of spec.segments) {
        expect(segment.from, `${id} ${segment.kind}`).toBe(position)
        expect(segment.to).toBeGreaterThan(segment.from)
        position = segment.to
      }
      expect(position).toBe(spec.axisLength)
      // Every piece is centered on the middle of the other axis, so they line up when laid out in a row.
      const crossSize = spec.orientation === 'horizontal' ? height : width
      for (const segment of spec.segments) expect(segment.cross[0] + segment.cross[1]).toBe(crossSize)
    })
  }
})

describe('pipe geometry', () => {
  const spec = scadaStretchSpec('horizontal-pipe')!
  const symbol = { width: 200, height: 200 }

  it('keeps thickness and connectors while the length grows from 120 to 300 px', () => {
    const config = { pipeThickness: 20, pipeCapSize: 28 }
    const geometry = resolvePipeGeometry(spec, config, { width: 120, height: 28 }, symbol)
    const short = planScadaStretch(spec, geometry)
    const longer = planScadaStretch(spec, resolvePipeGeometry(spec, config, { width: 300, height: 28 }, symbol))
    expect(geometry.thickness).toBe(20)
    expect(longer).toEqual(short)
    const fixed = short.items.filter((item) => !item.flexible)
    // 2 connectors (14 units at 0.28) and 2 border corners (3 units at 20/72).
    for (const end of fixed.filter((item) => item.segment.kind === 'end')) expect(end.length).toBeCloseTo(3.92)
    expect(fixed.filter((item) => item.segment.kind === 'body').every((item) => item.cross === 20)).toBe(true)
    expect(short.items.filter((item) => item.flexible)).toHaveLength(1)
    expect(short.crossSize).toBeCloseTo(28)
  })

  it('has a minimum length that keeps the fixed pieces apart', () => {
    const geometry = resolvePipeGeometry(
      spec,
      { pipeThickness: 20, pipeCapSize: 28 },
      { width: 100, height: 28 },
      symbol,
    )
    const plan = planScadaStretch(spec, geometry)
    const fixed = plan.items.reduce((sum, item) => sum + item.length, 0)
    expect(plan.minLength).toBeGreaterThan(fixed)
    expect(plan.minLength).toBe(Math.ceil(fixed + 4))
    const broken = planScadaStretch(scadaStretchSpec('horizontal-broken-pipe')!, geometry)
    expect(broken.minLength).toBeGreaterThan(plan.minLength)
    expect(broken.items.filter((item) => item.flexible)).toHaveLength(2)
  })

  it('takes missing values from the way the symbol is drawn in its frame, so turning it on keeps the look', () => {
    const geometry = resolvePipeGeometry(spec, {}, { width: 120, height: 120 }, symbol)
    expect(geometry.thickness).toBeCloseTo(43.2)
    expect(geometry.capSize).toBeCloseTo(60)
    expect(geometry.outlineWidth).toBe(1.5)
  })

  it('limits values to the allowed range and ignores invalid ones', () => {
    const geometry = resolvePipeGeometry(
      spec,
      { pipeThickness: 9999, pipeCapSize: 'wide', pipeOutlineWidth: 0 },
      { width: 120, height: 120 },
      symbol,
    )
    expect(geometry.thickness).toBe(200)
    expect(geometry.capSize).toBeCloseTo(277.8, 0)
    expect(geometry.outlineWidth).toBe(0.5)
  })

  it('sizes the short side of the frame from thickness and connectors around the same center', () => {
    const frame = pipeFrameForGeometry(
      spec,
      { thickness: 20, capSize: 28, outlineWidth: 1.5 },
      { x: 10, y: 100, width: 300, height: 60 },
    )
    expect(frame).toEqual({ x: 10, y: 116, width: 300, height: 28 })
    const vertical = pipeFrameForGeometry(
      scadaStretchSpec('vertical-pipe')!,
      { thickness: 20, capSize: 28, outlineWidth: 1.5 },
      { x: 100, y: 10, width: 60, height: 300 },
    )
    expect(vertical).toEqual({ x: 116, y: 10, width: 28, height: 300 })
  })

  it('only treats supported symbols in stretch mode as smart-resize pipes', () => {
    expect(isStretchSymbol({ iconSet: 'scada', symbol: 'horizontal-pipe', scadaResizeMode: 'stretch' })).toBe(true)
    expect(isStretchSymbol({ iconSet: 'scada', symbol: 'horizontal-pipe' })).toBe(false)
    expect(isStretchSymbol({ iconSet: 'scada', symbol: 'centrifugal-pump', scadaResizeMode: 'stretch' })).toBe(false)
    expect(isStretchSymbol({ iconSet: 'lucide', symbol: 'horizontal-pipe', scadaResizeMode: 'stretch' })).toBe(false)
  })
})
