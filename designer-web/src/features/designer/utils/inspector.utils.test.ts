import { describe, expect, it } from 'vitest'
import type { WidgetConfig } from '@/features/widgets/types'
import { hasFrameStyle, hasShadowEffect } from './inspector.utils'

describe('hasShadowEffect', () => {
  it('is false for a plain widget', () => {
    expect(hasShadowEffect({})).toBe(false)
    expect(hasShadowEffect({ shadowSize: 'none' })).toBe(false)
  })

  it('is true for a shadow preset', () => {
    expect(hasShadowEffect({ shadowSize: 'md' })).toBe(true)
  })

  it.each<[string, WidgetConfig]>([
    ['effects', { effects: [{ type: 'layer-blur', radius: 4 }] }],
    ['textShadow', { textShadow: { x: 1, y: 1, blur: 2, color: '#000000' } }],
    ['filter', { filter: { grayscale: 40 } }],
    ['blendMode', { blendMode: 'multiply' }],
    ['clipShape', { clipShape: 'circle' }],
  ])('is true when %s is set', (_name, config) => {
    expect(hasShadowEffect(config)).toBe(true)
  })

  it('is false for empty effect values and neutral blend or clip', () => {
    expect(
      hasShadowEffect({ effects: [], textShadow: undefined, filter: {}, blendMode: 'normal', clipShape: 'none' }),
    ).toBe(false)
  })
})

describe('hasFrameStyle', () => {
  it('is false for a plain widget', () => {
    expect(hasFrameStyle({})).toBe(false)
  })

  it.each<[string, WidgetConfig]>([
    ['fills', { fills: [{ type: 'solid', color: '#ff0000' }] }],
    ['radiusCorners', { radiusCorners: [4, 0, 0, 4] }],
    ['borderSides', { borderSides: { top: true, right: false, bottom: false, left: false } }],
    ['radius', { radius: 6 }],
  ])('is true when %s is set', (_name, config) => {
    expect(hasFrameStyle(config)).toBe(true)
  })

  it('is false for empty paint layers and corner lists', () => {
    expect(hasFrameStyle({ fills: [], radiusCorners: undefined })).toBe(false)
  })
})
