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
  type ScadaZoneColors,
} from './scada-svg.utils'

const RAW = import.meta.glob<string>('../../../assets/scada-symbols/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const SOURCES = Object.fromEntries(
  Object.entries(RAW).map(([path, text]) => [path.slice(path.lastIndexOf('/') + 1, -'.svg'.length), text]),
)

const SVG_OPEN =
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 100 100">'

function parse(id: string) {
  const root = parseScadaSvg(SOURCES[id] ?? id)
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

  it('gives every multi-color symbol at least one zone', () => {
    for (const id of Object.keys(SOURCES)) expect(Object.keys(zoneColors(id)).length, id).toBeGreaterThan(0)
    expect(zoneColors('template-valve')).toEqual({ primary: '#16a34a', secondary: '#f1f5f9' })
    expect(zoneColors('template-motor-pump').primary).toBe('#16a34a')
    // A drawing that is only lines: the lines are the main color.
    expect(zoneColors(`${SVG_OPEN}<path d="M0 0 L10 10" stroke="#1a1a1a"/></svg>`)).toEqual({ primary: '#1a1a1a' })
  })

  it('does not draw hidden alarm and liquid layers', () => {
    const root = parse(
      `${SVG_OPEN}<defs><pattern id="liquid"><rect width="4" height="4" fill="#38bdf8"/></pattern></defs>` +
        '<rect width="100" height="100" fill="#16a34a"/>' +
        '<g style="display: none"><rect width="100" height="50" fill="url(#liquid)"/></g></svg>',
    )
    expect(root.querySelector('pattern')).toBeNull()
    expect(new XMLSerializer().serializeToString(root)).not.toContain('display: none')
  })
})

describe('recoloring', () => {
  it('changes only the paints of the chosen zone and keeps shading, strokes and gradients', () => {
    const root = parse('template-motor-pump')
    const before = new XMLSerializer().serializeToString(root)
    applyScadaZoneColors(root, analyzeScadaSvg(root), { primary: '#2563eb' })
    const after = new XMLSerializer().serializeToString(root)
    expect(after).toContain('fill="#2563eb"')
    expect(after.toLowerCase()).not.toContain('fill="#16a34a"')
    // Housing, flanges and outline are other zones and stay.
    expect(after.toLowerCase()).toContain('fill="#cbd5e1"')
    expect(after.toLowerCase()).toContain('fill="#090d16"')
    expect(after).toMatch(/fill="url\(#_R_0_-/)
    expect(before.toLowerCase()).toContain('fill="#16a34a"')
  })

  it('keeps faint soft borders and translucent shading as drawn', () => {
    const root = parse('template-raw-water-basin')
    applyScadaZoneColors(root, analyzeScadaSvg(root), { primary: '#ff0000', secondary: '#00ff00', outline: '#0000ff' })
    const text = new XMLSerializer().serializeToString(root)
    expect(text).toContain('fill="#cbd5e1" fill-opacity="0.6"')
    expect(text).toContain('fill="#ffffff" fill-opacity="0.2"')
    expect(text).toMatch(/fill="url\(#_R_0_-/)
    expect(text).toContain('fill="#ff0000"')
    expect(text).toContain('fill="#00ff00"')
    expect(text).toContain('fill="#0000ff"')
  })

  it('never recolors mask and clip path content', () => {
    const root = parse(
      `${SVG_OPEN}<defs><mask id="m"><rect width="100" height="100" fill="white"/></mask>` +
        '<clipPath id="c"><rect width="100" height="100" fill="#fff"/></clipPath></defs>' +
        '<g clip-path="url(#c)" mask="url(#m)"><rect width="100" height="100" fill="#ffffff"/>' +
        '<rect width="50" height="50" fill="#d9d9d9"/><path d="M0 0 L100 100" stroke="#111827"/></g></svg>',
    )
    applyScadaZoneColors(root, analyzeScadaSvg(root), { primary: '#ff0000', secondary: '#00ff00', outline: '#0000ff' })
    expect(new XMLSerializer().serializeToString(root)).toContain('fill="#ff0000"')
    const mask = root.querySelector('mask rect')
    expect(mask?.getAttribute('fill')).toBe('white')
    expect(root.querySelector('clipPath rect')?.getAttribute('fill')).toBe('#fff')
  })

  it('does not change the shared source when one instance is recolored', () => {
    const root = parse('template-valve')
    const copy = root.cloneNode(true) as SVGSVGElement
    applyScadaZoneColors(copy, analyzeScadaSvg(copy), { primary: '#ff0000' })
    expect(new XMLSerializer().serializeToString(root).toLowerCase()).toContain('#16a34a')
    expect(new XMLSerializer().serializeToString(copy).toLowerCase()).not.toContain('#16a34a')
  })

  it('ignores colors that an image cannot resolve', () => {
    expect(scadaZoneColorValue('#2563eb')).toBe('#2563eb')
    expect(scadaZoneColorValue(' rgba(1, 2, 3, 0.5) ')).toBe('rgba(1, 2, 3, 0.5)')
    expect(scadaZoneColorValue('linear-gradient(90deg, #2563eb 0%, #0ea5e9 100%)')).toBe(
      'linear-gradient(90deg, #2563eb 0%, #0ea5e9 100%)',
    )
    expect(scadaZoneColorValue('var(--primary)')).toBeUndefined()
    expect(scadaZoneColorValue('url(#x)')).toBeUndefined()
    expect(scadaZoneColorValue('none')).toBeUndefined()
    expect(scadaZoneColorValue('currentColor')).toBeUndefined()
    expect(scadaZoneColorValue(12)).toBeUndefined()
    expect(scadaZoneColorValue('red;} body{display:none')).toBeUndefined()
  })

  it('injects SVG gradient defs when a SCADA zone uses a gradient paint', () => {
    const root = parse('template-valve')
    applyScadaZoneColors(root, analyzeScadaSvg(root), {
      primary: 'linear-gradient(180deg, #2563eb 0%, #0ea5e9 100%)',
    })
    const serialized = new XMLSerializer().serializeToString(root)
    expect(serialized).toContain('id="scada-zone-primary"')
    expect(serialized).toContain('fill="url(#scada-zone-primary)"')
    expect(serialized).toContain('stop-color="#2563eb"')
    expect(serialized).toContain('stop-color="#0ea5e9"')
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
      const copy = parse('template-motor-pump').cloneNode(true) as SVGSVGElement
      prefixSvgIds(copy, prefix)
      return { copy, text: new XMLSerializer().serializeToString(copy) }
    }
    const first = render('a1-')
    const second = render('b2-')
    const firstIds = idsOf(first.text)
    expect(firstIds.length).toBeGreaterThan(0)
    expect(firstIds.filter((id) => idsOf(second.text).includes(id))).toEqual([])
    // Gradients and clip paths are referenced under their new id.
    const definitions = [...first.copy.querySelectorAll('defs [id]')].map((element) => element.id)
    expect(definitions.length).toBeGreaterThan(0)
    for (const id of definitions) expect(first.text).toContain(`url(#${id})`)
    expect(first.text).not.toMatch(/url\(#_R_0_/)
  })

  it('rewrites url() and href references inside masks, clip paths and gradients', () => {
    const root = parse('template-motor')
    prefixSvgIds(root, 'x-')
    const text = new XMLSerializer().serializeToString(root)
    expect(text).toContain('clip-path="url(#x-m-fanClip)"')
    expect(text).not.toMatch(/url\(#(?!x-)/)

    const masked = parse(
      `${SVG_OPEN}<defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient>` +
        '<linearGradient id="g2" href="#g"/><mask id="m"><rect width="100" height="100" fill="url(#g2)"/></mask></defs>' +
        '<rect width="100" height="100" fill="#16a34a" mask="url(#m)"/></svg>',
    )
    prefixSvgIds(masked, 'x-')
    const maskedText = new XMLSerializer().serializeToString(masked)
    expect(maskedText).toContain('mask="url(#x-m)"')
    expect(maskedText).toContain('fill="url(#x-g2)"')
    expect(maskedText).toContain('href="#x-g"')
  })
})
