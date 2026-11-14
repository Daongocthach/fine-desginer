import { describe, expect, it } from 'vitest'
import { htmlSourceOf, safeWebViewUrl, webViewSandbox } from './web-view.utils'

describe('web view utils', () => {
  it('accepts only http and https URLs', () => {
    expect(safeWebViewUrl('https://example.com/a?b=1')).toBe('https://example.com/a?b=1')
    expect(safeWebViewUrl('  http://192.168.1.5:8080  ')).toBe('http://192.168.1.5:8080/')
    for (const bad of [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'data:text/html,<b>x</b>',
      'file:///etc/passwd',
      'ftp://host/x',
      '/relative/path',
      'example.com',
      '',
      '   ',
      undefined,
      42,
    ])
      expect(safeWebViewUrl(bad)).toBeUndefined()
  })

  it('defaults to the template source', () => {
    expect(htmlSourceOf(undefined)).toBe('template')
    expect(htmlSourceOf({})).toBe('template')
    expect(htmlSourceOf({ source: 'other' })).toBe('template')
    expect(htmlSourceOf({ source: 'url' })).toBe('url')
  })

  it('drops allow-scripts when scripts are off', () => {
    expect(webViewSandbox(undefined)).toContain('allow-scripts')
    expect(webViewSandbox(true)).toContain('allow-scripts')
    expect(webViewSandbox(false)).not.toContain('allow-scripts')
    expect(webViewSandbox(false)).toContain('allow-forms')
  })
})
