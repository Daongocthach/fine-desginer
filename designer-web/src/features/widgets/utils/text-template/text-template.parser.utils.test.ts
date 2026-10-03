import { describe, expect, it } from 'vitest'
import type { TextTemplatePlaceholderSegment } from '../../types'
import { TEXT_TEMPLATE_MAX_PLACEHOLDERS, TEXT_TEMPLATE_MAX_SOURCE_LENGTH } from './text-template.constants'
import {
  escapeTemplateText,
  getParsedTextTemplate,
  parseTextTemplate,
  placeholderAt,
  unescapeTemplateText,
} from './text-template.parser.utils'

function only(source: string): TextTemplatePlaceholderSegment {
  const parsed = parseTextTemplate(source)
  expect(parsed.placeholders).toHaveLength(1)
  return parsed.placeholders[0]
}

function codes(source: string): string[] {
  return parseTextTemplate(source).placeholders.flatMap((placeholder) => placeholder.issues.map((issue) => issue.code))
}

describe('parseTextTemplate', () => {
  it('splits text and placeholders with exact source ranges', () => {
    const source = 'Nhiệt độ: {{temp}} °C'
    const parsed = parseTextTemplate(source)
    expect(parsed.segments.map((segment) => [segment.type, segment.from, segment.to])).toEqual([
      ['text', 0, 10],
      ['placeholder', 10, 18],
      ['text', 18, source.length],
    ])
    const placeholder = parsed.placeholders[0]
    expect(source.slice(placeholder.from, placeholder.to)).toBe('{{temp}}')
    expect(source.slice(placeholder.aliasFrom, placeholder.aliasTo)).toBe('temp')
    expect(placeholder.issues).toEqual([])
  })

  it('parses several placeholders, repeated aliases, new lines and spaces', () => {
    const parsed = parseTextTemplate('A: {{ temp }}\nB: {{pressure|fixed:2}}\nC: {{temp}}')
    expect(parsed.placeholders.map((placeholder) => placeholder.alias)).toEqual(['temp', 'pressure', 'temp'])
    expect(parsed.placeholders[1].filters).toMatchObject([{ name: 'fixed', args: [{ kind: 'number', value: '2' }] }])
    expect(parsed.segments[2]).toMatchObject({ type: 'text', value: '\nB: ' })
  })

  it('reads filter chains with spaces around | and :', () => {
    const placeholder = only('{{ temp | fixed : 1 |  fallback :"--" }}')
    expect(placeholder.issues).toEqual([])
    expect(placeholder.filters.map((filter) => [filter.name, filter.args.map((arg) => arg.value)])).toEqual([
      ['fixed', ['1']],
      ['fallback', ['--']],
    ])
  })

  it('keeps |, : and }} inside quoted arguments and unescapes \\" and \\\\', () => {
    const placeholder = only('{{running | bool:"A|B:C}}":"say \\"hi\\" \\\\ ok"}} tail')
    expect(placeholder.issues).toEqual([])
    expect(placeholder.filters[0].args.map((arg) => arg.value)).toEqual(['A|B:C}}', 'say "hi" \\ ok'])
  })

  it('treats \\{{ outside placeholders as literal text', () => {
    const parsed = parseTextTemplate('Use \\{{name}} and {{x}}')
    expect(parsed.placeholders.map((placeholder) => placeholder.alias)).toEqual(['x'])
    expect(parsed.segments[0]).toMatchObject({ type: 'text', value: 'Use {{name}} and ' })
  })

  it('accepts Unicode text around placeholders', () => {
    const parsed = parseTextTemplate('Áp suất 🔥 {{p}} – xong')
    expect(parsed.segments.map((segment) => segment.type)).toEqual(['text', 'placeholder', 'text'])
    expect(parsed.segments[2]).toMatchObject({ value: ' – xong' })
  })

  it('reports aliases that do not match the alias rule', () => {
    expect(codes('{{1abc}}')).toEqual(['invalidAlias'])
    expect(codes('{{temp.value}}')).toEqual(['invalidAlias'])
    expect(codes('{{nhiệt}}')).toEqual(['invalidAlias'])
    expect(codes('{{}}')).toEqual(['missingAlias'])
    expect(codes('{{ | fixed:1}}')).toContain('missingAlias')
    expect(codes('{{a b}}')).toEqual(['unexpectedToken'])
  })

  it('validates fixed, bool, fallback and unknown filters', () => {
    expect(codes('{{t | fixed:0}}{{t | fixed:10}}')).toEqual([])
    expect(codes('{{t | fixed:11}}')).toEqual(['fixedArg'])
    expect(codes('{{t | fixed:-1}}')).toEqual(['fixedArg'])
    expect(codes('{{t | fixed:1.5}}')).toEqual(['fixedArg'])
    expect(codes('{{t | fixed}}')).toEqual(['fixedArg'])
    expect(codes('{{t | fixed:"1"}}')).toEqual(['fixedArg'])
    expect(codes('{{t | bool:"A"}}')).toEqual(['boolArgs'])
    expect(codes('{{t | bool:A:B}}')).toEqual(['boolArgs'])
    expect(codes('{{t | fallback:1}}')).toEqual(['fallbackArg'])
    expect(codes('{{t | fallback:"--" | fixed:1}}')).toEqual(['fallbackNotLast'])
    expect(codes('{{t | round}}')).toEqual(['unknownFilter'])
    expect(parseTextTemplate('{{t | round}}').placeholders[0].issues[0].params).toEqual({ name: 'round' })
    expect(codes('{{t |}}')).toEqual(['missingFilter'])
  })

  it('ends an unclosed placeholder at the line end', () => {
    const source = 'A {{temp | fixed:1\nB {{ok}}'
    const parsed = parseTextTemplate(source)
    const [broken, ok] = parsed.placeholders
    expect(broken.closed).toBe(false)
    expect(broken.issues.map((issue) => issue.code)).toEqual(['unclosed'])
    expect(source.slice(broken.from, broken.to)).toBe('{{temp | fixed:1')
    expect(ok).toMatchObject({ alias: 'ok', issues: [] })
  })

  it('reports an unterminated string', () => {
    const issues = codes('{{t | fallback:"--}} rest')
    expect(issues).toContain('unterminatedString')
    expect(issues).toContain('unclosed')
  })

  it('reports templates over the limits', () => {
    const tooLong = parseTextTemplate('x'.repeat(TEXT_TEMPLATE_MAX_SOURCE_LENGTH + 1))
    expect(tooLong.issues.map((issue) => issue.code)).toEqual(['tooLong'])
    const many = parseTextTemplate('{{a}}'.repeat(TEXT_TEMPLATE_MAX_PLACEHOLDERS + 1))
    expect(many.placeholders.at(-2)?.issues).toEqual([])
    expect(many.placeholders.at(-1)?.issues.map((issue) => issue.code)).toEqual(['tooManyPlaceholders'])
  })

  it('caches parses by source', () => {
    expect(getParsedTextTemplate('{{a}} cache')).toBe(getParsedTextTemplate('{{a}} cache'))
  })
})

describe('template helpers', () => {
  it('escapes and unescapes literal braces', () => {
    const text = 'Giá {{không}} \\{{x'
    const escaped = escapeTemplateText(text)
    expect(parseTextTemplate(escaped).placeholders).toEqual([])
    expect(
      parseTextTemplate(escaped)
        .segments.map((segment) => (segment.type === 'text' ? segment.value : ''))
        .join(''),
    ).toBe(text)
    expect(unescapeTemplateText('a \\{{b}} {{c}}')).toBe('a {{b}} {{c}}')
  })

  it('finds the placeholder at a caret offset', () => {
    const parsed = parseTextTemplate('ab {{x}} cd')
    expect(placeholderAt(parsed, 5)?.alias).toBe('x')
    expect(placeholderAt(parsed, 8)?.alias).toBe('x')
    expect(placeholderAt(parsed, 1)).toBeUndefined()
  })
})
