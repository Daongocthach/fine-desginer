import { describe, expect, it } from 'vitest'
import { parseTextTemplate } from '@/features/widgets/utils/text-template'
import {
  convertLegacyTextBinding,
  editorSourceOf,
  quoteTemplateString,
  replaceSourceRange,
  searchTemplateTags,
  staticTextConfig,
  textTemplateSampleSyntax,
} from './text-template-field.utils'
import { minimalChange } from './text-template-editor.utils'
import { TEXT_TEMPLATE_SAMPLE_IDS } from '../constants/text-template.constants'

const tag = { id: 'tag-1', name: 'Áp suất' }

describe('text template field helpers', () => {
  it('quotes string arguments the parser reads back', () => {
    const quoted = quoteTemplateString('say "hi" \\ | : }}')
    const parsed = parseTextTemplate(`{{a | fallback:${quoted}}}`)
    expect(parsed.placeholders[0].issues).toEqual([])
    expect(parsed.placeholders[0].filters[0].args[0].value).toBe('say "hi" \\ | : }}')
  })

  it('offers only valid help samples', () => {
    for (const id of TEXT_TEMPLATE_SAMPLE_IDS) {
      const syntax = textTemplateSampleSyntax(id, { on: 'Chạy "1"', off: 'Dừng' })
      expect(parseTextTemplate(syntax).placeholders[0].issues).toEqual([])
    }
  })

  it('converts legacy bindings with format, decimals and the static text as fallback', () => {
    expect(convertLegacyTextBinding({ property: 'text', tagId: 'tag-1' }, tag, 'N/A')).toEqual({
      template: {
        version: 1,
        source: '{{ap_suat | fallback:"N/A"}}',
        variables: [{ alias: 'ap_suat', tagId: 'tag-1' }],
      },
      changes: [],
    })
    const formatted = convertLegacyTextBinding(
      { property: 'text', tagId: 'tag-1', config: { format: 'P {{raw}}: {value} bar', decimals: 2 } },
      tag,
      'x',
    )
    expect(formatted.template.source).toBe('P \\{{raw}}: {{ap_suat | fixed:2}} bar')
    expect(formatted.changes).toEqual(['decimals'])
    const lossy = convertLegacyTextBinding(
      {
        property: 'text',
        tagId: 'tag-1',
        bindingType: 'TWO_WAY',
        transform: { offset: 1, invert: true, defaultResult: 'x' },
      },
      tag,
      '',
    )
    expect(lossy.changes).toEqual(['transform', 'rules', 'invert', 'write'])
  })

  it('reads the editor source and turns templates back into static text', () => {
    expect(editorSourceOf({ type: 'TEXT', config: { text: 'a {{b}}' } })).toBe('a \\{{b}}')
    const textTemplate = { version: 1, source: 'a \\{{b}} {{c}}', variables: [] }
    expect(editorSourceOf({ type: 'TEXT', config: { textTemplate } })).toBe(textTemplate.source)
    expect(staticTextConfig({ color: 'red', text: 'old', textTemplate })).toEqual({
      color: 'red',
      text: 'a {{b}} {{c}}',
    })
  })

  it('replaces source ranges within the length limit', () => {
    expect(replaceSourceRange('Hello world', 6, 11, '{{x}}')).toEqual({ source: 'Hello {{x}}', cursor: 11 })
    expect(replaceSourceRange('ab', 9, 9, 'c')).toEqual({ source: 'abc', cursor: 3 })
    expect(replaceSourceRange('a'.repeat(4000), 0, 0, 'b')).toBeNull()
  })

  it('searches tag names and addresses without case or diacritics', () => {
    const tags = [
      { id: '1', name: 'Nhiệt độ lò', address: 'Plant.Oven.Temp' },
      { id: '2', name: 'Đường ống', address: 'Plant.Pipe' },
    ]
    expect(searchTemplateTags(tags, 'NHIET').items.map((item) => item.id)).toEqual(['1'])
    expect(searchTemplateTags(tags, 'duong').items.map((item) => item.id)).toEqual(['2'])
    expect(searchTemplateTags(tags, 'oven').items.map((item) => item.id)).toEqual(['1'])
    expect(searchTemplateTags(tags, 'plant', 1)).toMatchObject({ total: 2, items: [{ id: '1' }] })
  })

  it('computes the minimal change between two texts', () => {
    expect(minimalChange('Hello world', 'Hello brave world')).toEqual({ from: 6, to: 6, insert: 'brave ' })
    expect(minimalChange('abc', 'abc')).toEqual({ from: 3, to: 3, insert: '' })
    expect(minimalChange('a{{x}}b', 'ab')).toEqual({ from: 1, to: 6, insert: '' })
  })
})
