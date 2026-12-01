import { describe, expect, it } from 'vitest'
import { resolveTextStyle, textBoxStyle, pickTextStyle } from './text-style.utils'

describe('text-style.utils', () => {
  it('resolves text style with default values', () => {
    const style = resolveTextStyle({})
    expect(style.fontWeight).toBe(400)
    expect(style.fontSize).toBe(16)
    expect(style.italic).toBe(false)
    expect(style.underline).toBe(false)
    expect(style.strikethrough).toBe(false)
  })

  it('resolves underline and strikethrough from config', () => {
    expect(resolveTextStyle({ textDecoration: 'underline' }).underline).toBe(true)
    expect(resolveTextStyle({ textDecoration: 'none' }).underline).toBe(false)
    expect(resolveTextStyle({ underline: true }).underline).toBe(true)
    expect(resolveTextStyle({ underline: false }).underline).toBe(false)
    expect(resolveTextStyle({ textDecoration: 'line-through' }).strikethrough).toBe(true)
    expect(resolveTextStyle({ strikethrough: true }).strikethrough).toBe(true)
    expect(resolveTextStyle({ textDecoration: 'underline line-through' })).toMatchObject({
      underline: true,
      strikethrough: true,
    })
  })

  it('applies textDecoration in textBoxStyle', () => {
    const normal = textBoxStyle(resolveTextStyle({}))
    expect(normal.textDecoration).toBeUndefined()

    const underlined = textBoxStyle(resolveTextStyle({ textDecoration: 'underline' }))
    expect(underlined.textDecoration).toBe('underline')

    const both = textBoxStyle(resolveTextStyle({ textDecoration: 'underline line-through' }))
    expect(both.textDecoration).toBe('underline line-through')
  })

  it('resolves shrinkToFit from textOverflow mode', () => {
    const shrinkStyle = resolveTextStyle({ textOverflow: 'shrink' })
    expect(shrinkStyle.shrinkToFit).toBe(true)
    expect(shrinkStyle.wrap).toBe(false)
    expect(shrinkStyle.ellipsis).toBe(false)

    const rendered = textBoxStyle(shrinkStyle)
    expect(rendered.whiteSpace).toBe('nowrap')

    const ellipsisStyle = resolveTextStyle({ textOverflow: 'ellipsis' })
    expect(ellipsisStyle.shrinkToFit).toBe(false)
    expect(ellipsisStyle.ellipsis).toBe(true)
  })

  it('picks text style keys including underline and textDecoration', () => {
    const picked = pickTextStyle({
      textDecoration: 'underline',
      underline: true,
      strikethrough: true,
      fontWeight: 700,
      customProperty: 'ignored',
    })
    expect(picked).toEqual({
      textDecoration: 'underline',
      underline: true,
      strikethrough: true,
      fontWeight: 700,
    })
  })

  it('applies background-clip text styling for gradient text colours', () => {
    const grad = 'linear-gradient(90deg, #2563eb 0%, #0ea5e9 100%)'
    const style = textBoxStyle(resolveTextStyle({ color: grad }))
    expect(style.backgroundImage).toBe(grad)
    expect(style.backgroundClip).toBe('text')
    expect(style.color).toBe('transparent')
  })
})
