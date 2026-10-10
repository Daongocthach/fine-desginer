import { describe, expect, it } from 'vitest'
import {
  dataTableSettings,
  filterDataTableRows,
  mergeDataTableColumns,
  toDataTablePreview,
  visibleDataTableColumns,
  DATA_TABLE_PREVIEW_ROWS,
} from './data-table.utils'

describe('dataTableSettings', () => {
  it('uses safe defaults for missing or invalid values', () => {
    expect(dataTableSettings({})).toMatchObject({
      connectionId: '',
      query: '',
      maxRows: 100,
      columns: [],
      refreshMs: 0,
      pageSize: 10,
      showSearch: true,
      showHeader: true,
      rowHeight: 32,
      fontSize: 12,
      preview: null,
    })
    expect(
      dataTableSettings({
        dataMaxRows: 9999,
        dataRefreshMs: 2000,
        dataPageSize: 7,
        dataRowHeight: 4,
        dataFontSize: 99,
      }),
    ).toMatchObject({ maxRows: 500, refreshMs: 0, pageSize: 10, rowHeight: 20, fontSize: 24 })
  })

  it('reads configured columns, dropping invalid and duplicate entries', () => {
    const settings = dataTableSettings({
      dataRefreshMs: 5000,
      dataPageSize: 20,
      dataColumns: [
        { key: 'id', label: 'ID', visible: false, align: 'right' },
        { key: 'id', label: 'again' },
        { label: 'no key' },
        { key: 'name', align: 'sideways' },
      ],
    })
    expect(settings.refreshMs).toBe(5000)
    expect(settings.pageSize).toBe(20)
    expect(settings.columns).toEqual([
      { key: 'id', label: 'ID', visible: false, align: 'right' },
      { key: 'name', label: 'name', visible: true, align: 'left' },
    ])
  })
})

describe('mergeDataTableColumns', () => {
  it('keeps settings of existing columns, adds new ones with type defaults and drops removed ones', () => {
    const merged = mergeDataTableColumns(
      [
        { key: 'name', label: 'Tên', visible: true, align: 'center' },
        { key: 'gone', label: 'Gone', visible: true, align: 'left' },
      ],
      [
        { key: 'id', name: 'id', type: 'number' },
        { key: 'name', name: 'name', type: 'string' },
        { key: 'ok', name: 'ok', type: 'boolean' },
      ],
    )
    expect(merged).toEqual([
      { key: 'id', label: 'id', visible: true, align: 'right' },
      { key: 'name', label: 'Tên', visible: true, align: 'center' },
      { key: 'ok', label: 'ok', visible: true, align: 'center' },
    ])
  })
})

describe('visibleDataTableColumns', () => {
  it('shows visible configured columns, then unconfigured ones, never binary ones', () => {
    const columns = visibleDataTableColumns(
      [
        { key: 'name', label: 'Tên', visible: true, align: 'left' },
        { key: 'id', label: 'ID', visible: false, align: 'right' },
      ],
      [
        { key: 'id', name: 'id' },
        { key: 'name', name: 'name' },
        { key: 'extra', name: 'extra', type: 'number' },
        { key: 'blob', name: 'blob', binary: true },
      ],
    )
    expect(columns.map((column) => column.key)).toEqual(['name', 'extra'])
    expect(columns[1].align).toBe('right')
  })
})

describe('filterDataTableRows', () => {
  it('matches the shown cells case-insensitively', () => {
    const rows = [
      { id: 1, name: 'Line A', secret: 'x' },
      { id: 2, name: 'Line B', secret: 'line a' },
    ]
    const columns = [{ key: 'id' }, { key: 'name' }]
    expect(filterDataTableRows(rows, columns, 'line a')).toEqual([rows[0]])
    expect(filterDataTableRows(rows, columns, '  ')).toEqual(rows)
    expect(filterDataTableRows(rows, columns, '2')).toEqual([rows[1]])
  })
})

describe('toDataTablePreview', () => {
  it('keeps only the first rows', () => {
    const rows = Array.from({ length: 50 }, (_, id) => ({ id }))
    expect(toDataTablePreview({ columns: [{ key: 'id', name: 'id' }], rows }).rows).toHaveLength(
      DATA_TABLE_PREVIEW_ROWS,
    )
  })
})
