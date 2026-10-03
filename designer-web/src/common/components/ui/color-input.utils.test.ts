import { describe, expect, it } from 'vitest'
import { formatColor, parseColor, toPickerHex } from './color-input.utils'

describe('color-input.utils', () => {
  describe('parseColor', () => {
    it('parses 6-digit hex colors with 100% alpha', () => {
      expect(parseColor('#38bdf8')).toEqual({ hex: '#38bdf8', alpha: 100, hasAlpha: false })
      expect(parseColor('#FFFFFF')).toEqual({ hex: '#ffffff', alpha: 100, hasAlpha: false })
    })

    it('parses 3-digit hex colors', () => {
      expect(parseColor('#fff')).toEqual({ hex: '#ffffff', alpha: 100, hasAlpha: false })
      expect(parseColor('#3b8')).toEqual({ hex: '#33bb88', alpha: 100, hasAlpha: false })
    })

    it('parses 8-digit hex colors with alpha', () => {
      expect(parseColor('#38bdf880')).toEqual({ hex: '#38bdf8', alpha: 50, hasAlpha: true })
      expect(parseColor('#00000000')).toEqual({ hex: '#000000', alpha: 0, hasAlpha: true })
      expect(parseColor('#ffffffcc')).toEqual({ hex: '#ffffff', alpha: 80, hasAlpha: true })
      expect(parseColor('#ffffffFF')).toEqual({ hex: '#ffffff', alpha: 100, hasAlpha: true })
    })

    it('parses 4-digit hex colors with alpha', () => {
      expect(parseColor('#fff8')).toEqual({ hex: '#ffffff', alpha: 53, hasAlpha: true })
      expect(parseColor('#0000')).toEqual({ hex: '#000000', alpha: 0, hasAlpha: true })
    })

    it('parses rgba and rgb strings', () => {
      expect(parseColor('rgba(255, 255, 255, 0.5)')).toEqual({ hex: '#ffffff', alpha: 50, hasAlpha: true })
      expect(parseColor('rgba(15, 23, 42, 0.55)')).toEqual({ hex: '#0f172a', alpha: 55, hasAlpha: true })
      expect(parseColor('rgb(255, 0, 0)')).toEqual({ hex: '#ff0000', alpha: 100, hasAlpha: false })
      expect(parseColor('rgb(255 0 0 / 75%)')).toEqual({ hex: '#ff0000', alpha: 75, hasAlpha: true })
    })

    it('parses transparent keyword', () => {
      expect(parseColor('transparent')).toEqual({ hex: '#000000', alpha: 0, hasAlpha: true })
    })

    it('falls back on invalid strings or empty values', () => {
      expect(parseColor('')).toEqual({ hex: '#ffffff', alpha: 100, hasAlpha: false })
      expect(parseColor('invalid', '#2563eb')).toEqual({ hex: '#2563eb', alpha: 100, hasAlpha: false })
    })
  })

  describe('formatColor', () => {
    it('returns 6-digit hex when alpha is 100%', () => {
      expect(formatColor('#38bdf8', 100)).toBe('#38bdf8')
      expect(formatColor('#ffffff', 120)).toBe('#ffffff') // clamped
    })

    it('returns 8-digit hex when alpha is less than 100%', () => {
      expect(formatColor('#38bdf8', 50)).toBe('#38bdf880')
      expect(formatColor('#ffffff', 80)).toBe('#ffffffcc')
      expect(formatColor('#ffffff', 0)).toBe('#ffffff00')
      expect(formatColor('#ffffff', -10)).toBe('#ffffff00') // clamped
    })
  })

  describe('toPickerHex', () => {
    it('extracts base 6-digit hex from any color format', () => {
      expect(toPickerHex('#38bdf880')).toBe('#38bdf8')
      expect(toPickerHex('#fff')).toBe('#ffffff')
      expect(toPickerHex('rgba(255, 0, 0, 0.5)')).toBe('#ff0000')
      expect(toPickerHex('transparent')).toBe('#000000')
    })
  })
})
