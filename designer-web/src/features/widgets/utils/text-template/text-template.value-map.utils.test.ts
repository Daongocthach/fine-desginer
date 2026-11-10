import { describe, expect, it } from 'vitest'
import { resolveTextTemplate } from './text-template.resolver.utils'
import { getParsedTextTemplate } from './text-template.parser.utils'
import { buildValueMapSource, parseValueMapSource, valueMapTemplate } from './text-template.value-map.utils'

const TAG = '10000000-0000-4000-8000-000000000001'

describe('value table (map filter)', () => {
  it('builds a source that parses without issues and reads back the same rows', () => {
    const rows = [{ value: '1', text: 'AA' }, { value: '2', text: 'AB' }]
    const source = buildValueMapSource('value', rows, '--')
    expect(source).toBe('{{value | map:"1":"AA":"2":"AB" | fallback:"--"}}')
    expect(getParsedTextTemplate(source).issues).toEqual([])
    expect(parseValueMapSource(source)).toEqual({ alias: 'value', rows, fallback: '--' })
  })

  it('escapes quotes and backslashes in texts', () => {
    const source = buildValueMapSource('value', [{ value: '1', text: 'A "B" \\C' }], '--')
    expect(parseValueMapSource(source)?.rows).toEqual([{ value: '1', text: 'A "B" \\C' }])
  })

  it('shows the matching text, otherwise the fallback', () => {
    const template = valueMapTemplate('value', TAG, [{ value: '1', text: 'AA' }, { value: '2', text: 'AB' }], '--')
    const read = (value: unknown) => resolveTextTemplate(template, { [TAG]: { value, quality: 'Good' } } as never).text
    expect(read(1)).toBe('AA')
    expect(read(2)).toBe('AB')
    expect(read(3)).toBe('--')
    expect(read('2')).toBe('AB')
  })

  it('shows the fallback when the reading is bad or missing', () => {
    const template = valueMapTemplate('value', TAG, [{ value: '1', text: 'AA' }], '--')
    expect(resolveTextTemplate(template, { [TAG]: { value: 1, quality: 'Bad' } } as never).text).toBe('--')
    expect(resolveTextTemplate(template, undefined).text).toBe('--')
  })

  it('does not treat text around the placeholder as a value table', () => {
    expect(parseValueMapSource('T: {{value | fallback:"--"}} °C')).toBeUndefined()
  })

  it('does not treat a source with other filters as a value table', () => {
    expect(parseValueMapSource('{{value | fixed:1 | fallback:"--"}}')).toBeUndefined()
  })

  it('flags an odd number of map arguments', () => {
    const issues = getParsedTextTemplate('{{value | map:"1" | fallback:"--"}}').placeholders[0].issues
    expect(issues.map((issue) => issue.code)).toContain('mapArgs')
  })
})
