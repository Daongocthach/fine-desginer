import { describe, expect, it } from 'vitest'
import { calculateShrunkFontSize, MIN_SHRINK_FONT_SIZE } from './shrink-text.utils'

describe('calculateShrunkFontSize', () => {
  it('keeps configured font size if text fits box width and height', () => {
    const size = calculateShrunkFontSize({
      configuredFontSize: 24,
      currentFontSize: 24,
      textWidth: 100,
      textHeight: 25,
      boxWidth: 200,
      boxHeight: 50,
    })
    expect(size).toBe(24)
  })

  it('reduces font size proportionally when text is wider than box', () => {
    // 200px text in 100px box at 20px font size -> should shrink to 10px
    const size = calculateShrunkFontSize({
      configuredFontSize: 20,
      currentFontSize: 20,
      textWidth: 200,
      textHeight: 20,
      boxWidth: 100,
      boxHeight: 40,
    })
    expect(size).toBe(10)
  })

  it('reduces font size when text is taller than box', () => {
    // 100px text in 100px box, but 40px height in 20px box at 20px font size
    const size = calculateShrunkFontSize({
      configuredFontSize: 20,
      currentFontSize: 20,
      textWidth: 100,
      textHeight: 40,
      boxWidth: 100,
      boxHeight: 20,
    })
    expect(size).toBe(10)
  })

  it('never exceeds the configured font size even if box expands', () => {
    const size = calculateShrunkFontSize({
      configuredFontSize: 16,
      currentFontSize: 10,
      textWidth: 50,
      textHeight: 12,
      boxWidth: 500,
      boxHeight: 200,
    })
    expect(size).toBe(16)
  })

  it('respects sensible minimum font size (default 8px)', () => {
    // Huge text (1000px) in tiny box (20px)
    const size = calculateShrunkFontSize({
      configuredFontSize: 24,
      currentFontSize: 24,
      textWidth: 1000,
      textHeight: 30,
      boxWidth: 20,
      boxHeight: 30,
    })
    expect(size).toBe(MIN_SHRINK_FONT_SIZE)
    expect(size).toBe(8)
  })

  it('allows smaller configured font size if configured below default min', () => {
    const size = calculateShrunkFontSize({
      configuredFontSize: 6,
      currentFontSize: 6,
      textWidth: 100,
      textHeight: 10,
      boxWidth: 20,
      boxHeight: 20,
    })
    expect(size).toBe(6)
  })

  it('handles zero or invalid dimensions gracefully', () => {
    expect(
      calculateShrunkFontSize({
        configuredFontSize: 18,
        currentFontSize: 18,
        textWidth: 0,
        textHeight: 20,
        boxWidth: 100,
        boxHeight: 30,
      }),
    ).toBe(18)

    expect(
      calculateShrunkFontSize({
        configuredFontSize: 18,
        currentFontSize: 18,
        textWidth: 100,
        textHeight: 20,
        boxWidth: 0,
        boxHeight: 30,
      }),
    ).toBe(18)
  })
})
