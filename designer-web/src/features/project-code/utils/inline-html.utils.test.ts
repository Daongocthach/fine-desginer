import { describe, expect, it } from 'vitest'
import { DEFAULT_INLINE_HTML_NAME, inlineHtmlNameOf, inlineHtmlOf, sourceHash } from './inline-html.utils'

describe('inline HTML helpers', () => {
  it('reads the inline source and ignores non-string values', () => {
    expect(inlineHtmlOf({ htmlSource: '<b>x</b>' })).toBe('<b>x</b>')
    expect(inlineHtmlOf({ htmlSource: null })).toBe('')
    expect(inlineHtmlOf({})).toBe('')
  })

  it('falls back to the default file name', () => {
    expect(inlineHtmlNameOf({ htmlFileName: 'pump.html' })).toBe('pump.html')
    expect(inlineHtmlNameOf({ htmlFileName: '  ' })).toBe(DEFAULT_INLINE_HTML_NAME)
    expect(inlineHtmlNameOf({})).toBe(DEFAULT_INLINE_HTML_NAME)
  })

  it('changes the hash when the source changes', () => {
    expect(sourceHash('<p>a</p>')).toBe(sourceHash('<p>a</p>'))
    expect(sourceHash('<p>a</p>')).not.toBe(sourceHash('<p>b</p>'))
  })
})
