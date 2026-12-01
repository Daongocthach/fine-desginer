import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SVG_ICON_COLOR,
  SVG_ICON_MAX_LENGTH,
  sanitizeSvgIcon,
  svgIconColor,
  svgIconDataUrl,
} from './svg-icon.utils'

const cleaned = (code: string) => {
  const result = sanitizeSvgIcon(code)
  if (!result.ok) throw new Error(`expected valid SVG, got ${result.error}`)
  return result.svg
}

describe('sanitizeSvgIcon', () => {
  it('reports empty, oversized, malformed and non-SVG code', () => {
    expect(sanitizeSvgIcon('  ')).toEqual({ ok: false, error: 'empty' })
    expect(sanitizeSvgIcon(undefined)).toEqual({ ok: false, error: 'empty' })
    expect(sanitizeSvgIcon(`<svg>${' '.repeat(SVG_ICON_MAX_LENGTH)}</svg>`)).toEqual({ ok: false, error: 'tooLarge' })
    expect(sanitizeSvgIcon('<svg><path></svg>')).toEqual({ ok: false, error: 'invalid' })
    expect(sanitizeSvgIcon('<div xmlns="http://www.w3.org/1999/xhtml"/>')).toEqual({ ok: false, error: 'notSvg' })
    expect(sanitizeSvgIcon('<!DOCTYPE svg [<!ENTITY a "x">]><svg/>')).toEqual({ ok: false, error: 'invalid' })
  })

  it('adds the SVG namespace and a viewBox from width/height', () => {
    const svg = cleaned('<svg width="48" height="24"><rect width="48" height="24"/></svg>')
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(svg).toContain('viewBox="0 0 48 24"')
    expect(svg).toContain('<rect')
  })

  it('removes scripts, event handlers, foreignObject, animation and external links', () => {
    const svg = cleaned(
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="alert(1)" viewBox="0 0 24 24">' +
        '<script>alert(1)</script><foreignObject><div/></foreignObject>' +
        '<set attributeName="href" to="javascript:alert(1)"/>' +
        '<a href="javascript:alert(1)"><circle cx="12" cy="12" r="4" onclick="x()"/></a>' +
        '<image href="https://evil.example/x.png"/><use xlink:href="#shape"/></svg>',
    )
    expect(svg).not.toMatch(/script|onload|onclick|foreignObject|<set|evil\.example|javascript/i)
    expect(svg).toContain('<circle')
    expect(svg).toContain('href="#shape"')
  })
})

describe('svg icon color and size', () => {
  it('replaces currentColor with a safe widget color', () => {
    const url = svgIconDataUrl('<svg stroke="currentColor" fill="CurrentColor"/>', '#ff0000')
    expect(decodeURIComponent(url)).toBe('data:image/svg+xml;charset=utf-8,<svg stroke="#ff0000" fill="#ff0000"/>')
    expect(svgIconColor('red"/><script>')).toBe(DEFAULT_SVG_ICON_COLOR)
    expect(svgIconColor(undefined)).toBe(DEFAULT_SVG_ICON_COLOR)
    expect(svgIconColor('rgba(1, 2, 3, 0.5)')).toBe('rgba(1, 2, 3, 0.5)')
    expect(svgIconColor('linear-gradient(90deg, #2563eb 0%, #0ea5e9 100%)')).toBe(
      'linear-gradient(90deg, #2563eb 0%, #0ea5e9 100%)',
    )
  })

  it('injects SVG gradient defs when painting an icon with a gradient', () => {
    const grad = 'linear-gradient(90deg, #2563eb 0%, #0ea5e9 100%)'
    const url = svgIconDataUrl('<svg xmlns="http://www.w3.org/2000/svg"><path stroke="currentColor" fill="none"/></svg>', grad)
    const decoded = decodeURIComponent(url)
    expect(decoded).toContain('id="svg-icon-paint"')
    expect(decoded).toContain('stroke="url(#svg-icon-paint)"')
    expect(decoded).toContain('stop-color="#2563eb"')
    expect(decoded).toContain('stop-color="#0ea5e9"')
  })
})
