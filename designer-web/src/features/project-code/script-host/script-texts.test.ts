import { describe, expect, it } from 'vitest'
import { scriptTextResolver } from './script-texts'

describe('scriptTextResolver', () => {
  const glossary = [{ key: 'status_stopped', texts: { en: 'STOPPED', vi: 'ĐÃ DỪNG', 'zh-TW': '已停止' } }]

  it('resolves Language table tokens in the runtime language', () => {
    expect(scriptTextResolver(glossary, 'vi', 'en')('{t.status_stopped}')).toBe('ĐÃ DỪNG')
    expect(scriptTextResolver(glossary, 'zh-TW', 'en')('Set 1: {t.status_stopped}')).toBe('Set 1: 已停止')
  })

  it('falls back to the default language and leaves plain texts alone', () => {
    expect(scriptTextResolver(glossary, 'zh-CN', 'en')('{t.status_stopped}')).toBe('STOPPED')
    expect(scriptTextResolver(glossary, 'vi', 'en')('STOPPED')).toBe('STOPPED')
  })
})
