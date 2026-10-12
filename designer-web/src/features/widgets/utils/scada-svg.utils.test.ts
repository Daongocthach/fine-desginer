import { describe, expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { SCADA_SYMBOL_ZONES } from '../constants/scada-symbol-zones.constants'
import {
  analyzeScadaSvg,
  applyScadaZoneColors,
  normalizeHex,
  parseScadaSvg,
  prefixSvgIds,
  scadaZoneColorValue,
  sliceScadaSvg,
  type ScadaZoneColors,
} from './scada-svg.utils'

const RAW = import.meta.glob<string>(
  ['../../../assets/scada-symbols/*.svg', '!../../../assets/scada-symbols/pid-*.svg'],
  { query: '?raw', import: 'default', eager: true },
)
const SOURCES = Object.fromEntries(
  Object.entries(RAW).map(([path, text]) => [path.slice(path.lastIndexOf('/') + 1, -'.svg'.length), text]),
)

function parse(id: string) {
  const root = parseScadaSvg(SOURCES[id])
  if (!root) throw new Error(`cannot parse ${id}`)
  return root
}

function zoneColors(id: string): ScadaZoneColors {
  return Object.fromEntries(analyzeScadaSvg(parse(id)).map((info) => [info.zone, info.original]))
}

describe('scada zones of the bundled catalog', () => {
  it('lists the zones of every multi-color symbol in the generated table', () => {
    const expected = Object.fromEntries(
      Object.keys(SOURCES)
        .sort()
        .map((id) => [id, zoneColors(id)]),
    )
    if (process.env.UPDATE_SCADA_ZONES) {
      const lines = Object.entries(expected).map(
        ([id, zones]) =>
          `  '${id}': { ${Object.entries(zones)
            .map(([zone, color]) => `${zone}: '${color}'`)
            .join(', ')} },`,
      )
      const file = join(process.cwd(), 'src/features/widgets/constants/scada-symbol-zones.constants.ts')
      writeFileSync(
        file,
        [
          "import type { ScadaZoneColors } from '../utils/scada-svg.utils'",
          '',
          '/**',
          ' * Color zones of every multi-color SCADA symbol and the original color of each zone.',
          ' * Generated from the SVG files: UPDATE_SCADA_ZONES=1 npx vitest run src/features/widgets/utils/scada-svg.utils.test.ts',
          ' * (the test below fails when the table and the files differ).',
          ' */',
          'export const SCADA_SYMBOL_ZONES: Readonly<Record<string, ScadaZoneColors>> = {',
          ...lines,
          '}',
          '',
        ].join('\n'),
      )
      return
    }
    expect(SCADA_SYMBOL_ZONES).toEqual(expected)
  })

  it('gives every multi-color symbol at least one zone and keeps pipe bodies in the primary zone', () => {
    for (const id of Object.keys(SOURCES)) expect(Object.keys(zoneColors(id)).length, id).toBeGreaterThan(0)
    expect(zoneColors('horizontal-pipe')).toEqual({ primary: '#ffffff', secondary: '#d9d9d9', outline: '#727171' })
    expect(zoneColors('centrifugal-pump').primary).toBe('#1c943e')
    // A drawing that is only lines: the lines are the main color.
    expect(zoneColors('horizontal-connector-hp')).toEqual({ primary: '#1a1a1a' })
  })

  it('does not draw hidden alarm and liquid layers', () => {
    const root = parse('horizontal-pipe')
    expect(root.querySelector('pattern')).toBeNull()
    expect(new XMLSerializer().serializeToString(root)).not.toContain('display: none')
  })
})

describe('recoloring', () => {
  it('changes only the paints of the chosen zone and keeps shading, strokes and gradients', () => {
    const root = parse('centrifugal-pump')
    const before = new XMLSerializer().serializeToString(root)
    applyScadaZoneColors(root, analyzeScadaSvg(root), { primary: '#2563eb' })
    const after = new XMLSerializer().serializeToString(root)
    expect(after).toContain('fill="#2563eb"')
    expect(after.toLowerCase()).not.toContain('#1c943e')
    // Flanges and outline are other zones and stay.
    expect(after.toLowerCase()).toContain('#d9d9d9')
    expect(after).toContain('#727171')
    expect(before.toLowerCase()).toContain('#1c943e')
  })

  it('keeps faint soft borders and translucent shading as drawn', () => {
    const root = parse('horizontal-pipe')
    applyScadaZoneColors(root, analyzeScadaSvg(root), { primary: '#ff0000', secondary: '#00ff00', outline: '#0000ff' })
    const text = new XMLSerializer().serializeToString(root)
    expect(text).toContain('stroke="#000" stroke-opacity=".12"')
    expect(text).toContain('url(#paint0_linear_955_27716)')
    expect(text).toContain('fill="#ff0000"')
    expect(text).toContain('fill="#00ff00"')
    expect(text).toContain('stroke="#0000ff"')
  })

  it('never recolors mask and clip path content', () => {
    const root = parse('pump-hp')
    applyScadaZoneColors(root, analyzeScadaSvg(root), { primary: '#ff0000', secondary: '#00ff00', outline: '#0000ff' })
    const mask = root.querySelector('mask')
    expect(mask?.getAttribute('fill')).toBe('white')
    expect(root.querySelector('clipPath rect')?.getAttribute('fill')).toBe('#fff')
  })

  it('does not change the shared source when one instance is recolored', () => {
    const root = parse('horizontal-ball-valve')
    const copy = root.cloneNode(true) as SVGSVGElement
    applyScadaZoneColors(copy, analyzeScadaSvg(copy), { primary: '#ff0000' })
    expect(new XMLSerializer().serializeToString(root).toLowerCase()).toContain('#1c943e')
    expect(new XMLSerializer().serializeToString(copy).toLowerCase()).not.toContain('#1c943e')
  })

  it('ignores colors that an image cannot resolve', () => {
    expect(scadaZoneColorValue('#2563eb')).toBe('#2563eb')
    expect(scadaZoneColorValue(' rgba(1, 2, 3, 0.5) ')).toBe('rgba(1, 2, 3, 0.5)')
    expect(scadaZoneColorValue('var(--primary)')).toBeUndefined()
    expect(scadaZoneColorValue('url(#x)')).toBeUndefined()
    expect(scadaZoneColorValue('none')).toBeUndefined()
    expect(scadaZoneColorValue('currentColor')).toBeUndefined()
    expect(scadaZoneColorValue(12)).toBeUndefined()
    expect(scadaZoneColorValue('red;} body{display:none')).toBeUndefined()
  })

  it('normalizes hex notations', () => {
    expect(normalizeHex('#FFF')).toBe('#ffffff')
    expect(normalizeHex('#1A1A1A')).toBe('#1a1a1a')
    expect(normalizeHex('white')).toBe('#ffffff')
    expect(normalizeHex('url(#a)')).toBeNull()
  })
})

describe('independent ids', () => {
  const idsOf = (text: string) => [...text.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1])

  it('gives two instances of the same symbol disjoint ids with working references', () => {
    const render = (prefix: string) => {
      const copy = parse('horizontal-pipe').cloneNode(true) as SVGSVGElement
      prefixSvgIds(copy, prefix)
      return new XMLSerializer().serializeToString(copy)
    }
    const first = render('a1-')
    const second = render('b2-')
    const firstIds = idsOf(first)
    expect(firstIds.length).toBeGreaterThan(0)
    expect(firstIds.filter((id) => idsOf(second).includes(id))).toEqual([])
    for (const id of firstIds) expect(first).toContain(`url(#${id})`)
    expect(first).not.toMatch(/url\(#paint/)
  })

  it('rewrites url() and href references inside masks, clip paths and gradients', () => {
    const root = parse('pump-hp')
    prefixSvgIds(root, 'x-')
    const text = new XMLSerializer().serializeToString(root)
    expect(text).toContain('clip-path="url(#x-clip0_3214_60796)"')
    expect(text).toContain('mask="url(#x-path-20-inside-1_3214_60796)"')
    expect(text).not.toMatch(/url\(#(?!x-)/)
  })
})

describe('slices', () => {
  it('draws a cropped piece at an exact size', () => {
    const svg = sliceScadaSvg(parse('horizontal-pipe'), {
      crop: { x: 0, y: 50, width: 14, height: 100 },
      width: 4,
      height: 28,
      stretch: true,
      outlineWidth: 1.5,
      idPrefix: 'p0-',
    })
    expect(svg).toContain('viewBox="0 50 14 100"')
    expect(svg).toContain('width="4"')
    expect(svg).toContain('preserveAspectRatio="none"')
    expect(svg).toContain('vector-effect="non-scaling-stroke"')
    expect(svg).toContain('stroke-width="1.5"')
  })
})
