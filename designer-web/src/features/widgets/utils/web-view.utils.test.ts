import { describe, expect, it } from 'vitest'
import {
  htmlSourceOf,
  keptWebViewUrls,
  nextMountedUrls,
  safeWebViewUrl,
  webViewSandbox,
  withLocaleParam,
} from './web-view.utils'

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

  it('keeps the safe, distinct pages of a kept list', () => {
    expect(keptWebViewUrls(undefined)).toBeUndefined()
    expect(keptWebViewUrls('https://a.example/')).toBeUndefined()
    expect(keptWebViewUrls(['https://a.example', 'javascript:x', 'https://a.example/'])).toEqual(['https://a.example/'])
  })

  it('never moves a mounted page', () => {
    expect(nextMountedUrls(['a', 'b', 'c'], ['c', 'a', 'd'])).toEqual(['a', 'c', 'd'])
    expect(nextMountedUrls([], ['b', 'a'])).toEqual(['b', 'a'])
  })

  it('passes the runtime language as the lang parameter', () => {
    expect(withLocaleParam('http://localhost:9003/', 'en')).toBe('http://localhost:9003/?lang=en')
    expect(withLocaleParam('http://h/p?a=1&lang=vi', 'zh-TW')).toBe('http://h/p?a=1&lang=zh-TW')
    expect(withLocaleParam('http://h/', undefined)).toBe('http://h/')
  })
})
