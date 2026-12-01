import { describe, expect, it } from 'vitest'
import type { EffectLayer, FillLayer, PatternFill } from '../types/frame-style.types'
import {
  borderWidthCss,
  clipPathCss,
  colorFilterCss,
  effectsStyle,
  fillCssLayers,
  fillsStyle,
  fadeColor,
  patternImages,
  radiusCss,
  widgetFrameStyle,
} from './frame-style.utils'

describe('fills', () => {
  it('paints a linear gradient with its stops sorted by position', () => {
    const fill: FillLayer = {
      type: 'linear',
      angle: 90,
      stops: [
        { color: '#ff0000', position: 100 },
        { color: '#00ff00', position: 0 },
      ],
    }
    expect(fillCssLayers(fill)).toEqual([
      {
        image: 'linear-gradient(90deg, #00ff00 0%, #ff0000 100%)',
        size: '100% 100%',
        repeat: 'no-repeat',
        position: '0 0',
        blend: 'normal',
      },
    ])
  })

  it('paints a radial gradient around its centre, circle or ellipse', () => {
    const circle = fillCssLayers({
      type: 'radial',
      shape: 'circle',
      centerX: 25,
      centerY: 75,
      stops: [
        { color: '#ffffff', position: 0 },
        { color: '#000000', position: 100 },
      ],
    })
    expect(circle[0].image).toBe('radial-gradient(circle at 25% 75%, #ffffff 0%, #000000 100%)')

    const ellipse = fillCssLayers({
      type: 'radial',
      stops: [
        { color: '#ffffff', position: 0 },
        { color: '#000000', position: 100 },
      ],
    })
    expect(ellipse[0].image).toBe('radial-gradient(ellipse at 50% 50%, #ffffff 0%, #000000 100%)')
  })

  it('tiles an image when fit is tile and covers by default', () => {
    const tiled = fillCssLayers({ type: 'image', src: '/a.png', fit: 'tile' })
    expect(tiled).toEqual([{ image: 'url("/a.png")', size: 'auto', repeat: 'repeat', position: '0 0', blend: 'normal' }])

    const cover = fillCssLayers({ type: 'image', src: '/b.png' })
    expect(cover[0]).toMatchObject({ size: 'cover', repeat: 'no-repeat', position: 'center' })
  })

  it('escapes quotes in an image source so the url() stays valid', () => {
    const [layer] = fillCssLayers({ type: 'image', src: 'a"b.png' })
    expect(layer.image).toBe('url("a\\"b.png")')
  })

  it('paints a crosshatch pattern as two diagonal line layers', () => {
    const fill: PatternFill = { type: 'pattern', pattern: 'crosshatch', color: '#333333', spacing: 10, thickness: 2 }
    const layers = fillCssLayers(fill)
    expect(layers).toHaveLength(2)
    expect(layers[0].image).toBe('repeating-linear-gradient(45deg, #333333 0 2px, transparent 2px 10px)')
    expect(layers[1].image).toBe('repeating-linear-gradient(-45deg, #333333 0 2px, transparent 2px 10px)')
  })

  it('skips a hidden layer', () => {
    const hidden: FillLayer = { type: 'solid', color: '#123456', hidden: true }
    expect(fillCssLayers(hidden)).toEqual([])
    expect(fillsStyle([hidden], '#ffffff')).toEqual({ background: '#ffffff' })
  })

  it('fades a solid layer with its opacity using color-mix', () => {
    const [layer] = fillCssLayers({ type: 'solid', color: '#123456', opacity: 0.5 })
    expect(layer.image).toBe('linear-gradient(color-mix(in srgb, #123456 50%, transparent), color-mix(in srgb, #123456 50%, transparent))')
    expect(fadeColor('#123456', 1)).toBe('#123456')
  })

  it('keeps the background colour under the layers', () => {
    const style = fillsStyle([{ type: 'solid', color: '#ff0000' }], '#ffffff')
    expect(style.backgroundColor).toBe('#ffffff')
    expect(style.backgroundImage).toBe('linear-gradient(#ff0000, #ff0000)')
    expect(style.backgroundBlendMode).toBeUndefined()
  })

  it('sets background blend modes only when a layer blends', () => {
    const style = fillsStyle(
      [
        { type: 'solid', color: '#ff0000', blendMode: 'multiply' },
        { type: 'solid', color: '#00ff00' },
      ],
      '#ffffff',
    )
    expect(style.backgroundBlendMode).toBe('multiply, normal')
  })
})

describe('effects', () => {
  it('prefixes an inner shadow with inset', () => {
    const { boxShadow } = effectsStyle(
      [{ type: 'inner-shadow', x: 1, y: 2, blur: 3, spread: 0, color: '#000000' }],
      undefined,
    )
    expect(boxShadow).toBe('inset 1px 2px 3px 0px #000000')
  })

  it('appends the shadowSize preset after the custom shadows', () => {
    const { boxShadow } = effectsStyle(
      [{ type: 'drop-shadow', x: 0, y: 4, blur: 6, spread: 0, color: '#112233' }],
      'md',
    )
    expect(boxShadow).toBe(
      '0px 4px 6px 0px #112233, 0 4px 8px -2px rgba(15, 23, 42, 0.10), 0 2px 4px -2px rgba(15, 23, 42, 0.06)',
    )
  })

  it('sums layer blur radii and skips hidden effects', () => {
    const effects: EffectLayer[] = [
      { type: 'layer-blur', radius: 2 },
      { type: 'layer-blur', radius: 3 },
      { type: 'layer-blur', radius: 9, hidden: true },
    ]
    expect(effectsStyle(effects, undefined).layerBlur).toBe(5)
  })

  it('sums backdrop blur radii into one backdrop-filter', () => {
    const { backdropFilter } = effectsStyle(
      [
        { type: 'backdrop-blur', radius: 4 },
        { type: 'backdrop-blur', radius: 6 },
      ],
      undefined,
    )
    expect(backdropFilter).toBe('blur(10px)')
  })

  it('applies layer blur through the filter, not the backdrop', () => {
    const style = widgetFrameStyle({ effects: [{ type: 'layer-blur', radius: 5 }] })
    expect(style.filter).toBe('blur(5px)')
    expect(style.backdropFilter).toBeUndefined()
  })
})

describe('filters', () => {
  it('omits neutral values', () => {
    expect(colorFilterCss({ brightness: 100, contrast: 100, saturate: 100, grayscale: 0, invert: 0, hueRotate: 0 })).toBeUndefined()
    expect(colorFilterCss(undefined)).toBeUndefined()
  })

  it('writes only the values that differ from neutral', () => {
    expect(colorFilterCss({ brightness: 120, sepia: 30 })).toBe('brightness(120%) sepia(30%)')
    expect(colorFilterCss({ hueRotate: -45, grayscale: 50 })).toBe('grayscale(50%) hue-rotate(-45deg)')
  })
})

describe('radius and border', () => {
  it('uses radiusCorners over the single radius', () => {
    expect(radiusCss(4, [1, 2, 3, 4])).toBe('1px 2px 3px 4px')
    expect(widgetFrameStyle({ radius: 4, radiusCorners: [1, 2, 3, 4] }).borderRadius).toBe('1px 2px 3px 4px')
    expect(widgetFrameStyle({ radius: 4 }).borderRadius).toBe(4)
  })

  it('ignores radiusCorners that are not four numbers', () => {
    expect(radiusCss(4, [1, 2, 3])).toBe(4)
  })

  it('draws only the border sides that are on', () => {
    expect(borderWidthCss(2, { top: true, right: false, bottom: true, left: false })).toBe('2px 0px 2px 0px')
    expect(
      widgetFrameStyle({
        borderColor: '#000000',
        borderWidth: 3,
        borderSides: { top: false, right: true, bottom: true, left: true },
      }).borderWidth,
    ).toBe('0px 3px 3px 3px')
  })
})

describe('clip path and text', () => {
  it('maps a clip shape to a clip-path', () => {
    expect(clipPathCss('circle')).toBe('circle(50% at 50% 50%)')
    expect(clipPathCss('none')).toBeUndefined()
    expect(clipPathCss('unknown')).toBeUndefined()
    expect(widgetFrameStyle({ clipShape: 'diamond' }).clipPath).toBe('polygon(50% 0, 100% 50%, 50% 100%, 0 50%)')
  })

  it('omits text-transform none', () => {
    expect(widgetFrameStyle({ textTransform: 'none' }).textTransform).toBeUndefined()
    expect(widgetFrameStyle({ textTransform: 'uppercase' }).textTransform).toBe('uppercase')
  })
})

describe('widgetFrameStyle', () => {
  it('gives only background when that is the only key set', () => {
    const style = widgetFrameStyle({ background: '#abcdef' })
    expect(style.background).toBe('#abcdef')
    expect(style.backgroundImage).toBeUndefined()
    expect(style.borderWidth).toBeUndefined()
    expect(style.opacity).toBeUndefined()
  })

  it('pattern fills produce one background layer per CSS image', () => {
    const style = widgetFrameStyle({
      background: '#ffffff',
      fills: [{ type: 'pattern', pattern: 'grid', color: '#000000' }],
    })
    expect(style.backgroundImage).toBe(
      'repeating-linear-gradient(180deg, #000000 0 1.5px, transparent 1.5px 8px), repeating-linear-gradient(90deg, #000000 0 1.5px, transparent 1.5px 8px)',
    )
    expect(patternImages({ type: 'pattern', pattern: 'dots', color: '#000000' })).toHaveLength(1)
  })
})

describe('fillsStyle with a legacy CSS gradient background', () => {
  it('paints the gradient as the bottom layer instead of a background colour', () => {
    const style = fillsStyle([{ type: 'solid', color: '#ff0000' }], 'linear-gradient(red, blue)')
    expect(style.backgroundColor).toBeUndefined()
    expect(String(style.backgroundImage).endsWith('linear-gradient(red, blue)')).toBe(true)
  })
})

describe('gradient border, fade and shadow fallback', () => {
  const grad = 'linear-gradient(90deg, #2563eb 0%, #0ea5e9 100%)'

  it('fades every stop in a gradient paint', () => {
    expect(fadeColor(grad, 0.5)).toBe(
      'linear-gradient(90deg, color-mix(in srgb, #2563eb 50%, transparent) 0%, color-mix(in srgb, #0ea5e9 50%, transparent) 100%)',
    )
  })

  it('falls back to the first stop colour for box-shadow effects', () => {
    const { boxShadow } = effectsStyle([{ type: 'drop-shadow', x: 0, y: 2, blur: 4, spread: 0, color: grad }], undefined)
    expect(boxShadow).toBe('0px 2px 4px 0px #2563eb')
  })

  it('renders gradient border with borderImage when sharp and padding-box/border-box when rounded', () => {
    const sharp = widgetFrameStyle({ borderColor: grad, borderWidth: 2 })
    expect(sharp.borderColor).toBe('transparent')
    expect(sharp.borderImage).toBe(`${grad} 1`)

    const rounded = widgetFrameStyle({ borderColor: grad, borderWidth: 2, radius: 12, background: '#ffffff' })
    expect(rounded.borderColor).toBe('transparent')
    expect(rounded.borderImage).toBeUndefined()
    expect(rounded.background).toBe(`linear-gradient(#ffffff, #ffffff) padding-box, ${grad} border-box`)
  })
})
