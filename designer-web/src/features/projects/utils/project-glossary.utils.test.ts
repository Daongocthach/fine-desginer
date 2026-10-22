import { describe, expect, it } from 'vitest'
import type { DesignerWidget } from '@/features/widgets/types'
import {
  applyGlossaryToWidgets,
  findGlossaryTokens,
  glossaryToken,
  resolveGlossaryTokens,
} from './project-glossary.utils'

const terms = new Map<string, Record<string, string>>([
  ['start_pump', { vi: 'Khởi động bơm', en: 'Start pump' }],
  ['tank', { vi: 'Bồn chứa' }],
])

describe('resolveGlossaryTokens', () => {
  it('uses the text of the locale in use', () => {
    expect(resolveGlossaryTokens('{t.start_pump}', terms, 'en', 'vi')).toBe('Start pump')
  })

  it('falls back to the default language, then to the key', () => {
    expect(resolveGlossaryTokens('{t.tank}', terms, 'en', 'vi')).toBe('Bồn chứa')
    expect(resolveGlossaryTokens('{t.missing_term}', terms, 'en', 'vi')).toBe('{t.missing_term}')
    expect(resolveGlossaryTokens('{t.tank}', new Map([['tank', {}]]), 'en', 'vi')).toBe('tank')
  })

  it('keeps text without tokens and single-brace text untouched', () => {
    expect(resolveGlossaryTokens('Bơm {{tag}} {x}', terms, 'en', 'vi')).toBe('Bơm {{tag}} {x}')
  })

  it('builds the token written by users', () => {
    expect(glossaryToken('start_pump')).toBe('{t.start_pump}')
  })
})

function widget(id: string, config: Record<string, unknown>): DesignerWidget {
  return { id, type: 'TEXT', config } as unknown as DesignerWidget
}

describe('applyGlossaryToWidgets', () => {
  it('resolves tokens in translatable texts only and copies the changed widget', () => {
    const source = [widget('a', { text: '{t.start_pump} ON', color: '{t.start_pump}' }), widget('b', { text: 'plain' })]
    const glossary = [{ key: 'start_pump', texts: { vi: 'Khởi động bơm', en: 'Start pump' } }]
    const [first, second] = applyGlossaryToWidgets(source, glossary, 'en', 'vi')
    expect(first.config).toEqual({ text: 'Start pump ON', color: '{t.start_pump}' })
    expect(source[0].config.text).toBe('{t.start_pump} ON')
    expect(second).toBe(source[1])
  })

  it('resolves the source of a text template too', () => {
    const source = [widget('a', { textTemplate: { version: 1, source: '{t.tank}: {{level}}', variables: [] } })]
    const glossary = [{ key: 'tank', texts: { vi: 'Bồn chứa' } }]
    const [result] = applyGlossaryToWidgets(source, glossary, 'vi', 'vi')
    expect((result.config.textTemplate as { source: string }).source).toBe('Bồn chứa: {{level}}')
  })

  it('returns the widgets unchanged when there is no glossary', () => {
    const source = [widget('a', { text: '{t.tank}' })]
    expect(applyGlossaryToWidgets(source, [], 'en', 'vi')).toBe(source)
  })
})

describe('findGlossaryTokens', () => {
  it('returns each token with its key and range', () => {
    expect(findGlossaryTokens('{t.alarm} {t.yes}!')).toEqual([
      { key: 'alarm', from: 0, to: 9 },
      { key: 'yes', from: 10, to: 17 },
    ])
    expect(findGlossaryTokens('no terms {t.} {x.alarm}')).toEqual([])
  })
})
