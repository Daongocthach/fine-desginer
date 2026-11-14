import { describe, expect, it } from 'vitest'
import { filterRowIndices, remapRowMarkers, tableFilterText } from './table-filter.utils'

const text = (value: unknown) => (value === undefined ? '' : String(value))
const rows = [
  { name: 'Pump A', level: 12 },
  { name: 'Valve', level: 80 },
  { name: 'pump B', level: undefined },
]

describe('tableFilterText', () => {
  it('reads strings and numbers, ignores anything else', () => {
    expect(tableFilterText({ filterText: '  pump ' })).toBe('pump')
    expect(tableFilterText({ filterText: 80 })).toBe('80')
    expect(tableFilterText({ filterText: null })).toBe('')
    expect(tableFilterText({})).toBe('')
  })
})

describe('filterRowIndices', () => {
  it('keeps every row (null) without a filter', () => {
    expect(filterRowIndices(rows, ['name'], '  ', text)).toBeNull()
  })

  it('matches a case-insensitive substring over the visible columns only', () => {
    expect(filterRowIndices(rows, ['name', 'level'], 'PUMP', text)).toEqual([0, 2])
    expect(filterRowIndices(rows, ['name'], '80', text)).toEqual([])
    expect(filterRowIndices(rows, ['name', 'level'], '80', text)).toEqual([1])
  })
})

describe('remapRowMarkers', () => {
  it('moves markers of kept rows to their new position and drops the rest', () => {
    const markers = new Set(['0:a', '1:a', '2:b'])
    expect([...(remapRowMarkers(markers, [2, 0]) ?? [])].sort()).toEqual(['0:b', '1:a'])
    expect(remapRowMarkers(undefined, [0])).toBeUndefined()
  })
})
