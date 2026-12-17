import { describe, expect, it } from 'vitest'
import type { TagValueSnapshot } from '@/features/tags/types/tag-value.types'
import type { TextTemplateConfig } from '../../types'
import { aliasBaseFromName, aliasForTag } from './text-template.alias.utils'
import { TEXT_TEMPLATE_MAX_VARIABLES } from './text-template.constants'
import {
  getTextTemplate,
  readTextTemplate,
  removeTemplateVariable,
  resolveTextTemplate,
  setTemplateVariable,
  textTemplateIssues,
  textTemplateTagIds,
} from './text-template.resolver.utils'

const reading = (value: unknown, quality = 'Good') => ({ value, quality, timestamp: 't', datasourceId: 'd' })

function template(source: string, variables: Record<string, string> = { temp: 'tag-temp' }): TextTemplateConfig {
  return {
    version: 1,
    source,
    variables: Object.entries(variables).map(([alias, tagId]) => ({ alias, tagId })),
  }
}

function render(source: string, snapshot: TagValueSnapshot, variables?: Record<string, string>) {
  return resolveTextTemplate(template(source, variables), snapshot).text
}

describe('resolveTextTemplate', () => {
  it('renders one and several tags, repeating aliases', () => {
    const snapshot = { 'tag-temp': reading(28.5), 'tag-p': reading(6.2) }
    const variables = { temp: 'tag-temp', pressure: 'tag-p' }
    expect(render('Nhiệt độ: {{temp}} °C', snapshot)).toBe('Nhiệt độ: 28.50 °C')
    expect(render('{{temp}}/{{pressure | fixed:2}}\n{{temp}}', snapshot, variables)).toBe('28.50/6.20\n28.50')
  })

  it('keeps trailing zeros, negative numbers and the fixed limits', () => {
    expect(render('{{temp | fixed:1}}', { 'tag-temp': reading(28) })).toBe('28.0')
    expect(render('{{temp | fixed:0}}', { 'tag-temp': reading(2.5) })).toBe('3')
    expect(render('{{temp | fixed:2}}', { 'tag-temp': reading(-3.14159) })).toBe('-3.14')
    expect(render('{{temp | fixed:1}}', { 'tag-temp': reading(-0.04) })).toBe('0.0')
    expect(render('{{temp | fixed:10}}', { 'tag-temp': reading(1) })).toBe('1.0000000000')
    expect(render('{{temp | fixed:11}}', { 'tag-temp': reading(1) })).toBe('--')
  })

  it('maps booleans and 1/0 but never coerces strings', () => {
    const run = (value: unknown) => render('{{temp | bool:"Chạy":"Dừng"}}', { 'tag-temp': reading(value) })
    expect(run(true)).toBe('Chạy')
    expect(run(1)).toBe('Chạy')
    expect(run(false)).toBe('Dừng')
    expect(run(0)).toBe('Dừng')
    expect(run('false')).toBe('--')
    expect(run('1')).toBe('--')
    expect(run(2)).toBe('--')
  })

  it('formats seconds with duration and rejects negatives, text and arguments', () => {
    const run = (value: unknown, source = '{{temp | duration}}') => render(source, { 'tag-temp': reading(value) })
    expect(run(7149.6)).toBe('1h 59m')
    expect(run(750)).toBe('12m 30s')
    expect(run(45)).toBe('45s')
    expect(run(0)).toBe('0s')
    expect(run(-5)).toBe('--')
    expect(run('7149')).toBe('--')
    expect(run(60, '{{temp | duration:1}}')).toBe('--')
  })

  it('treats 0 and false as values, not as missing', () => {
    expect(render('{{temp | fallback:"N/A"}}', { 'tag-temp': reading(0) })).toBe('0.00')
    expect(render('{{temp}}', { 'tag-temp': reading(false) })).toBe('false')
    expect(render('{{temp}}', { 'tag-temp': reading('') })).toBe('')
  })

  it('uses fallback or -- for missing, null, bad quality and mismatched types', () => {
    expect(render('{{temp}}', {})).toBe('--')
    expect(render('{{temp | fallback:"N/A"}}', {})).toBe('N/A')
    expect(render('{{temp | fallback:"N/A"}}', { 'tag-temp': reading(null) })).toBe('N/A')
    expect(render('{{temp | fallback:"N/A"}}', { 'tag-temp': reading(5, 'BadNotConnected') })).toBe('N/A')
    expect(render('{{temp | fixed:1 | fallback:"N/A"}}', { 'tag-temp': reading('abc') })).toBe('N/A')
    expect(render('{{temp}}', { 'tag-temp': reading({ a: 1 }) })).toBe('--')
  })

  it('accepts readings without quality and non-bad qualities', () => {
    const snapshot = { 'tag-temp': { value: 3, timestamp: 't', datasourceId: 'd' } } as unknown as TagValueSnapshot
    expect(render('{{temp}}', snapshot)).toBe('3.00')
    expect(render('{{temp}}', { 'tag-temp': reading(4, 'FORCED') })).toBe('4.00')
    expect(render('{{temp}}', { 'tag-temp': reading(5, 'Uncertain') })).toBe('5.00')
  })

  it('renders unlinked aliases and broken placeholders deterministically', () => {
    expect(render('A {{other}} B', {})).toBe('A -- B')
    expect(render('A {{other | fallback:"?"}} B', {})).toBe('A ? B')
    expect(render('A {{temp | round}} B', { 'tag-temp': reading(1) })).toBe('A -- B')
    expect(render('A {{temp | fixed:1\nB {{temp}}', { 'tag-temp': reading(1) })).toBe('A --\nB 1.00')
    expect(render('Escaped \\{{temp}}', { 'tag-temp': reading(1) })).toBe('Escaped {{temp}}')
  })

  it('reports ok, partial, none and static status', () => {
    const variables = { a: 'tag-a', b: 'tag-b' }
    const status = (snapshot: TagValueSnapshot, source = '{{a}} {{b}} {{c}}') =>
      resolveTextTemplate(template(source, variables), snapshot)
    expect(status({ 'tag-a': reading(1), 'tag-b': reading(2) })).toMatchObject({
      status: 'ok',
      unboundAliases: ['c'],
    })
    expect(status({ 'tag-a': reading(1) })).toMatchObject({ status: 'partial', missingAliases: ['b'] })
    expect(status({})).toMatchObject({ status: 'none', boundAliases: ['a', 'b'] })
    expect(status({}, 'plain text')).toMatchObject({ status: 'static', text: 'plain text' })
  })
})

describe('textTemplateTagIds', () => {
  it('returns unique, sorted tags of valid linked placeholders only', () => {
    const value = template('{{b}} {{a}} {{b}} {{c}} {{d | round}}', {
      a: 'tag-2',
      b: 'tag-1',
      unused: 'tag-9',
      d: 'tag-4',
      e: 'tag-1',
    })
    expect(textTemplateTagIds(value)).toEqual(['tag-1', 'tag-2'])
    expect(textTemplateTagIds(undefined)).toEqual([])
  })
})

describe('textTemplateIssues', () => {
  it('adds unbound issues to syntax issues', () => {
    const issues = textTemplateIssues(template('{{temp}} {{x}} {{temp | round}}'))
    expect(issues.map((issue) => [issue.code, issue.params])).toEqual([
      ['unbound', { alias: 'x' }],
      ['unknownFilter', { name: 'round' }],
    ])
  })
})

describe('reading stored templates', () => {
  it('rejects malformed templates and drops invalid variables', () => {
    expect(readTextTemplate(undefined)).toBeUndefined()
    expect(readTextTemplate({ version: 2, source: '', variables: [] })).toBeUndefined()
    expect(readTextTemplate({ version: 1, source: 3 })).toBeUndefined()
    expect(
      readTextTemplate({
        version: 1,
        source: '{{a}}',
        variables: [{ alias: 'a', tagId: 't1' }, { alias: '1x', tagId: 't2' }, { alias: 'a', tagId: 't3' }, null],
      }),
    ).toEqual({ version: 1, source: '{{a}}', variables: [{ alias: 'a', tagId: 't1' }] })
  })

  it('only reads templates of TEXT widgets', () => {
    const textTemplate = { version: 1, source: 'x', variables: [] }
    expect(getTextTemplate({ type: 'TEXT', config: { textTemplate } })).toEqual(textTemplate)
    expect(getTextTemplate({ type: 'BUTTON', config: { textTemplate } })).toBeUndefined()
    expect(getTextTemplate({ type: 'TEXT', config: {} })).toBeUndefined()
  })
})

describe('variable helpers', () => {
  it('sets, replaces and removes links without touching the source', () => {
    const base = template('{{temp | fixed:1}}', {})
    const linked = setTemplateVariable(base, 'temp', 'tag-1')
    expect(linked).toEqual({ ...base, variables: [{ alias: 'temp', tagId: 'tag-1' }] })
    expect(setTemplateVariable(linked, 'temp', 'tag-2').variables).toEqual([{ alias: 'temp', tagId: 'tag-2' }])
    expect(removeTemplateVariable(linked, 'temp')).toEqual(base)
  })

  it('drops unused links when the variable list is full', () => {
    const variables = Object.fromEntries(
      Array.from({ length: TEXT_TEMPLATE_MAX_VARIABLES }, (_, i) => [`v${i}`, `t${i}`]),
    )
    const next = setTemplateVariable(template('{{v1}} {{x}}', variables), 'x', 'tx')
    expect(next.variables).toEqual([
      { alias: 'v1', tagId: 't1' },
      { alias: 'x', tagId: 'tx' },
    ])
  })
})

describe('aliases', () => {
  it('derives aliases from tag names', () => {
    expect(aliasBaseFromName('Nhiệt độ lò')).toBe('nhiet_do_lo')
    expect(aliasBaseFromName('Plant.Oven.Temperature')).toBe('plant_oven_temperature')
    expect(aliasBaseFromName('Đường ống #1')).toBe('duong_ong_1')
    expect(aliasBaseFromName('42 bar')).toBe('tag_42_bar')
    expect(aliasBaseFromName('!!!')).toBe('tag')
    expect(aliasBaseFromName('温度')).toBe('tag')
  })

  it('reuses the alias of a linked tag and avoids collisions', () => {
    const value = template('{{tag}} {{temp_2}}', { temp: 'tag-1', tag: 'tag-3' })
    expect(aliasForTag(value, { id: 'tag-1', name: 'Anything' })).toBe('temp')
    expect(aliasForTag(value, { id: 'tag-2', name: 'Temp' })).toBe('temp_3')
    expect(aliasForTag(value, { id: 'tag-4', name: '***' })).toBe('tag_2')
  })
})
