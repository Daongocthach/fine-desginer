import { describe, expect, it } from 'vitest'
import type { Tag } from '@/features/tags/types'
import {
  findHtmlTag,
  htmlTagCompletionContext,
  htmlTagLiterals,
  htmlTagRefIds,
  htmlTagRefsOf,
  resolveHtmlTagRefs,
  sameHtmlTagRefs,
  scanHtmlTagNames,
} from './html-tag-refs.utils'

const tag = (id: string, name: string): Tag =>
  ({ id, name, datasourceId: 'ds', externalId: id, address: name, dataType: 'FLOAT' }) as Tag

const HTML = `
<p>Level: <span data-tag="Tank1.Level"></span></p>
<script>
  fine.subscribe(['Tank1.Level', "Pump1.Running"], (tags) => {})
  const p = fine.readTag('Pump1.Pressure')
  fine.writeTag('Pump1.Start', true)
  fine.readTag('Pump' + i)
  fine.subscribe(\`Tank\${n}.Level\`, () => {})
</script>`

describe('scanHtmlTagNames', () => {
  it('lists literal names once, in order, and marks written ones', () => {
    const scan = scanHtmlTagNames(HTML)
    expect(scan.names).toEqual(['Tank1.Level', 'Pump1.Running', 'Pump1.Pressure', 'Pump1.Start'])
    expect([...scan.writes]).toEqual(['Pump1.Start'])
    expect(scan.dynamic).toBe(true)
  })

  it('is not dynamic when every name is literal', () => {
    expect(scanHtmlTagNames("fine.readTag('A'); fine.subscribe('B', cb)").dynamic).toBe(false)
    expect(scanHtmlTagNames('fine.subscribe([a, "B"], cb)')).toMatchObject({ names: ['B'], dynamic: true })
  })

  it('gives the offsets of each name inside its quotes', () => {
    const source = `fine.subscribe(['A', 'Bb']); <i data-tag="C">`
    expect(
      htmlTagLiterals(source).literals.map(({ name, start, end }) => [name, source.slice(start, end), end - start]),
    ).toEqual([
      ['A', 'A', 1],
      ['Bb', 'Bb', 2],
      ['C', 'C', 1],
    ])
  })
})

describe('resolveHtmlTagRefs', () => {
  const tags = [tag('id-a', 'Tank1.Level'), tag('id-b', 'Pump1.Start'), tag('id-c', 'Dup'), tag('id-d', 'Dup')]

  it('resolves unique names and keeps the write flag', () => {
    expect(resolveHtmlTagRefs(scanHtmlTagNames(HTML), tags)).toEqual([
      { name: 'Tank1.Level', tagId: 'id-a' },
      { name: 'Pump1.Start', tagId: 'id-b', write: true },
    ])
  })

  it('reports missing and ambiguous names', () => {
    expect(findHtmlTag('Nope', tags).status).toBe('missing')
    expect(findHtmlTag('Dup', tags).status).toBe('ambiguous')
    expect(findHtmlTag('Tank1.Level', tags)).toMatchObject({ status: 'ok', tag: { id: 'id-a' } })
  })
})

describe('saved references', () => {
  it('drops malformed entries', () => {
    const config = { htmlTagRefs: [{ name: 'A', tagId: 'id-a', write: true }, { name: '', tagId: 'x' }, 'bad'] }
    expect(htmlTagRefsOf(config)).toEqual([{ name: 'A', tagId: 'id-a', write: true }])
    expect(htmlTagRefIds(config)).toEqual(['id-a'])
    expect(htmlTagRefsOf({})).toEqual([])
  })

  it('compares name, id and write flag', () => {
    const refs = [{ name: 'A', tagId: 'id-a' }]
    expect(sameHtmlTagRefs(refs, [{ name: 'A', tagId: 'id-a' }])).toBe(true)
    expect(sameHtmlTagRefs(refs, [{ name: 'A', tagId: 'id-a', write: true }])).toBe(false)
    expect(sameHtmlTagRefs(refs, [])).toBe(false)
  })
})

describe('htmlTagCompletionContext', () => {
  it('suggests methods after `fine.`', () => {
    expect(htmlTagCompletionContext('  fine.re')).toEqual({ kind: 'method', prefix: 're' })
  })

  it('suggests tags inside a name argument', () => {
    expect(htmlTagCompletionContext("fine.readTag('Tan")).toEqual({ kind: 'tag', write: false, prefix: 'Tan' })
    expect(htmlTagCompletionContext('fine.writeTag("')).toEqual({ kind: 'tag', write: true, prefix: '' })
    expect(htmlTagCompletionContext('<span data-tag="Pu')).toEqual({ kind: 'tag', write: false, prefix: 'Pu' })
  })

  it('suggests tags only inside an open string of a subscribe list', () => {
    expect(htmlTagCompletionContext("fine.subscribe(['A', 'B")).toEqual({ kind: 'tag', write: false, prefix: 'B' })
    expect(htmlTagCompletionContext("fine.subscribe([\n  'A',\n  '")).toEqual({ kind: 'tag', write: false, prefix: '' })
    expect(htmlTagCompletionContext("fine.subscribe(['A', ")).toBeUndefined()
    expect(htmlTagCompletionContext("fine.readTag('A', ")).toBeUndefined()
  })
})
