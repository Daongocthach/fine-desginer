import { describe, expect, it } from 'vitest'
import { formatAlphaColor, parseAlphaColor } from './css-alpha-color.utils'

describe('parseAlphaColor', () => {
  it('reads rgba with a bare decimal alpha', () => {
    expect(parseAlphaColor('rgba(8,14,66,.35)')).toEqual({ hex: '#080E42', alpha: 0.35 })
  })
  it('reads hex, short hex and transparent', () => {
    expect(parseAlphaColor('#fff')).toEqual({ hex: '#FFFFFF', alpha: 1 })
    expect(parseAlphaColor('#00000080')).toEqual({ hex: '#000000', alpha: 0.5 })
    expect(parseAlphaColor('transparent')).toEqual({ hex: '#000000', alpha: 0 })
  })
  it('rejects other values', () => {
    expect(parseAlphaColor('var(--x)')).toBeUndefined()
  })
})

describe('formatAlphaColor', () => {
  it('writes rgba unless opaque', () => {
    expect(formatAlphaColor({ hex: '#080E42', alpha: 0.35 })).toBe('rgba(8, 14, 66, 0.35)')
    expect(formatAlphaColor({ hex: '#080e42', alpha: 1 })).toBe('#080E42')
  })
})
