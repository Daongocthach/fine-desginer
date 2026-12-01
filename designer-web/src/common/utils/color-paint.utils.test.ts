import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import {
  appendSvgDomGradient,
  cssAngleToSvgCoords,
  defaultGradientPaint,
  formatGradientPaint,
  gradientSummaryLabel,
  isGradientPaint,
  mapPaintColors,
  paintFallbackColor,
  paintToCss,
  parseGradientPaint,
  resolveSvgPaint,
  splitSvgStopColor,
  useSvgPaint,
} from './color-paint.utils'

describe('color-paint.utils', () => {
  describe('parseGradientPaint & isGradientPaint', () => {
    it('parses linear gradients with angles and hex/rgba stops', () => {
      const css = 'linear-gradient(90deg, #ff0000 0%, rgba(0, 128, 255, 0.5) 50%, #00ff00 100%)'
      expect(isGradientPaint(css)).toBe(true)
      expect(parseGradientPaint(css)).toEqual({
        type: 'linear',
        angle: 90,
        stops: [
          { color: '#ff0000', position: 0 },
          { color: 'rgba(0, 128, 255, 0.5)', position: 50 },
          { color: '#00ff00', position: 100 },
        ],
      })
    })

    it('parses linear gradients with direction keywords and omitted angle/positions', () => {
      expect(parseGradientPaint('linear-gradient(to right, #111, #222, #333)')).toEqual({
        type: 'linear',
        angle: 90,
        stops: [
          { color: '#111', position: 0 },
          { color: '#222', position: 50 },
          { color: '#333', position: 100 },
        ],
      })
      expect(parseGradientPaint('linear-gradient(#ffffff, #000000)')).toEqual({
        type: 'linear',
        angle: 180,
        stops: [
          { color: '#ffffff', position: 0 },
          { color: '#000000', position: 100 },
        ],
      })
    })

    it('parses radial gradients with shape, center, and defaults', () => {
      expect(parseGradientPaint('radial-gradient(circle at 25% 75%, #fff 0%, #000 100%)')).toEqual({
        type: 'radial',
        shape: 'circle',
        centerX: 25,
        centerY: 75,
        stops: [
          { color: '#fff', position: 0 },
          { color: '#000', position: 100 },
        ],
      })
      expect(parseGradientPaint('radial-gradient(#fff, #000)')).toEqual({
        type: 'radial',
        shape: 'ellipse',
        centerX: 50,
        centerY: 50,
        stops: [
          { color: '#fff', position: 0 },
          { color: '#000', position: 100 },
        ],
      })
    })

    it('rejects solid colours, empty values, and malformed gradients', () => {
      for (const invalid of [
        '',
        null,
        undefined,
        '#ffffff',
        'rgba(0,0,0,0.5)',
        'linear-gradient(#fff)',
        'linear-gradient(90deg, #fff',
        'linear-gradient(#fff, #000), linear-gradient(#111, #222)',
        'conic-gradient(#fff, #000)',
      ]) {
        expect(isGradientPaint(invalid)).toBe(false)
        expect(parseGradientPaint(invalid)).toBeNull()
      }
    })
  })

  describe('formatGradientPaint round-trip', () => {
    it('formats linear and radial gradients canonically', () => {
      const linear = formatGradientPaint({
        type: 'linear',
        angle: 135,
        stops: [
          { color: '#2563eb', position: 0 },
          { color: '#0ea5e9', position: 100 },
        ],
      })
      expect(linear).toBe('linear-gradient(135deg, #2563eb 0%, #0ea5e9 100%)')
      expect(parseGradientPaint(linear)).toEqual({
        type: 'linear',
        angle: 135,
        stops: [
          { color: '#2563eb', position: 0 },
          { color: '#0ea5e9', position: 100 },
        ],
      })

      const radial = formatGradientPaint({
        type: 'radial',
        shape: 'circle',
        centerX: 30,
        centerY: 70,
        stops: [
          { color: '#f59e0b', position: 10 },
          { color: '#ef4444', position: 90 },
        ],
      })
      expect(radial).toBe('radial-gradient(circle at 30% 70%, #f59e0b 10%, #ef4444 90%)')
      expect(parseGradientPaint(radial)).toEqual({
        type: 'radial',
        shape: 'circle',
        centerX: 30,
        centerY: 70,
        stops: [
          { color: '#f59e0b', position: 10 },
          { color: '#ef4444', position: 90 },
        ],
      })
    })
  })

  describe('paintFallbackColor, mapPaintColors, defaultGradientPaint & summary', () => {
    it('returns the first stop for gradients and the colour itself for solids', () => {
      expect(paintFallbackColor('#2563eb')).toBe('#2563eb')
      expect(paintFallbackColor('linear-gradient(90deg, #10b981 0%, #0284c7 100%)')).toBe('#10b981')
      expect(paintFallbackColor('', '#abcdef')).toBe('#abcdef')
    })

    it('maps solid and gradient stop colours', () => {
      expect(mapPaintColors('#fff', (c) => `fade(${c})`)).toBe('fade(#fff)')
      expect(
        mapPaintColors('linear-gradient(180deg, #111 0%, #222 100%)', (c) => `color-mix(in srgb, ${c} 50%, transparent)`),
      ).toBe(
        'linear-gradient(180deg, color-mix(in srgb, #111 50%, transparent) 0%, color-mix(in srgb, #222 50%, transparent) 100%)',
      )
    })

    it('creates sensible defaults and compact summary labels', () => {
      const linear = formatGradientPaint(defaultGradientPaint('linear', '#ef4444'))
      expect(linear).toBe('linear-gradient(180deg, #ef4444 0%, #0ea5e9 100%)')
      expect(gradientSummaryLabel(linear)).toBe('Linear 180°')

      const radial = formatGradientPaint(defaultGradientPaint('radial', '#0ea5e9'))
      expect(radial).toBe('radial-gradient(circle at 50% 50%, #0ea5e9 0%, #1e3a8a 100%)')
      expect(gradientSummaryLabel(radial)).toBe('Radial')
    })
  })

  describe('paintToCss', () => {
    const grad = 'linear-gradient(90deg, #2563eb 0%, #0ea5e9 100%)'

    it('handles background target', () => {
      expect(paintToCss('#2563eb', 'background')).toEqual({ backgroundColor: '#2563eb' })
      expect(paintToCss(grad, 'background')).toEqual({ background: grad })
      expect(paintToCss(undefined, 'background')).toEqual({})
    })

    it('handles text target with background-clip for gradients', () => {
      expect(paintToCss('#0f172a', 'text')).toEqual({ color: '#0f172a' })
      expect(paintToCss(grad, 'text')).toEqual({
        backgroundImage: grad,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent',
        WebkitTextFillColor: 'transparent',
      })
    })

    it('handles border target with borderImage or padding-box/border-box when rounded', () => {
      expect(paintToCss('#cbd5e1', 'border')).toEqual({ borderColor: '#cbd5e1' })
      expect(paintToCss(grad, 'border')).toEqual({
        borderColor: 'transparent',
        borderImage: `${grad} 1`,
      })
      expect(paintToCss(grad, 'border', { radius: 8, innerBackground: '#ffffff' })).toEqual({
        borderColor: 'transparent',
        background: `linear-gradient(#ffffff, #ffffff) padding-box, ${grad} border-box`,
      })
      // Transparent interior keeps borderImage so it does not fill the box.
      expect(paintToCss(grad, 'border', { radius: 8, innerBackground: 'transparent' })).toEqual({
        borderColor: 'transparent',
        borderImage: `${grad} 1`,
      })
    })
  })

  describe('SVG gradient helpers & useSvgPaint', () => {
    it('converts CSS angles to exact SVG linearGradient coordinates', () => {
      expect(cssAngleToSvgCoords(0)).toEqual({ x1: '50%', y1: '100%', x2: '50%', y2: '0%' })
      expect(cssAngleToSvgCoords(90)).toEqual({ x1: '0%', y1: '50%', x2: '100%', y2: '50%' })
      expect(cssAngleToSvgCoords(180)).toEqual({ x1: '50%', y1: '0%', x2: '50%', y2: '100%' })
      expect(cssAngleToSvgCoords(270)).toEqual({ x1: '100%', y1: '50%', x2: '0%', y2: '50%' })
      expect(cssAngleToSvgCoords(45)).toEqual({ x1: '0%', y1: '100%', x2: '100%', y2: '0%' })
      expect(cssAngleToSvgCoords(135)).toEqual({ x1: '0%', y1: '0%', x2: '100%', y2: '100%' })
    })

    it('splits alpha colours into stopColor and stopOpacity', () => {
      expect(splitSvgStopColor('#ff000080')).toEqual({ stopColor: '#ff0000', stopOpacity: 0.502 })
      expect(splitSvgStopColor('rgba(10, 20, 30, 0.4)')).toEqual({ stopColor: 'rgb(10, 20, 30)', stopOpacity: 0.4 })
      expect(splitSvgStopColor('transparent')).toEqual({ stopColor: '#000000', stopOpacity: 0 })
      expect(splitSvgStopColor('#2563eb')).toEqual({ stopColor: '#2563eb' })
    })

    it('resolves solid vs gradient SVG paints via useSvgPaint hook', () => {
      function Demo({ color }: { color: string }) {
        const { paint, defs } = useSvgPaint(color, 'tank')
        return createElement(
          'svg',
          null,
          defs ? createElement('defs', null, defs) : null,
          createElement('rect', { width: 10, height: 10, fill: paint }),
        )
      }

      const solid = render(createElement(Demo, { color: '#22c55e' }))
      expect(solid.container.querySelector('rect')).toHaveAttribute('fill', '#22c55e')
      expect(solid.container.querySelector('linearGradient')).toBeNull()

      const linear = render(createElement(Demo, { color: 'linear-gradient(90deg, #ff0000 0%, #0000ff 100%)' }))
      const gradEl = linear.container.querySelector('linearGradient')
      expect(gradEl).not.toBeNull()
      const gradId = gradEl!.getAttribute('id')!
      expect(gradId).toMatch(/^tank-/)
      expect(gradEl).toHaveAttribute('gradientUnits', 'objectBoundingBox')
      expect(gradEl).toHaveAttribute('x1', '0%')
      expect(gradEl).toHaveAttribute('x2', '100%')
      expect(linear.container.querySelector('rect')).toHaveAttribute('fill', `url(#${gradId})`)
      expect(linear.container.querySelectorAll('stop')).toHaveLength(2)

      const radial = render(createElement(Demo, { color: 'radial-gradient(circle at 20% 80%, #fff 0%, #000 100%)' }))
      const radEl = radial.container.querySelector('radialGradient')
      expect(radEl).not.toBeNull()
      expect(radEl).toHaveAttribute('cx', '20%')
      expect(radEl).toHaveAttribute('cy', '80%')
    })

    it('supports userSpaceOnUse gradients and DOM gradient creation', () => {
      const res = resolveSvgPaint('linear-gradient(90deg, #ff0000 0%, #0000ff 100%)', 'pipe-1', {
        gradientUnits: 'userSpaceOnUse',
        width: 200,
        height: 40,
      })
      expect(res.paint).toBe('url(#pipe-1)')
      const { container } = render(createElement('svg', null, createElement('defs', null, res.defs)))
      const el = container.querySelector('linearGradient')!
      expect(el).toHaveAttribute('gradientUnits', 'userSpaceOnUse')
      expect(el).toHaveAttribute('x1', '0')
      expect(el).toHaveAttribute('x2', '200')

      const doc = new DOMParser().parseFromString('<svg xmlns="http://www.w3.org/2000/svg"><defs/></svg>', 'image/svg+xml')
      const defs = doc.querySelector('defs')!
      appendSvgDomGradient(doc, defs, parseGradientPaint('linear-gradient(180deg, #111 0%, #222 100%)')!, 'z-1')
      const domGrad = defs.querySelector('linearGradient')!
      expect(domGrad.getAttribute('id')).toBe('z-1')
      expect(domGrad.querySelectorAll('stop')).toHaveLength(2)
    })
  })
})
