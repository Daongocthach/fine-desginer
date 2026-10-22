import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import type { WidgetBinding } from '../types'
import {
  DEFAULT_TAG_LIST_COLUMNS,
  TAG_LIST_MAX_PAGE_SIZE,
  bindCell,
  cellBindingIndex,
  formatTagReading,
  tagListSettings,
  tagTableRowSource,
  cellBindingProperty,
  cellFormat,
  parseCellBindingProperty,
  pruneCellBindings,
  setCellFormat,
  tagTableConfig,
  tagTableModel,
  unbindCell,
  parseTableCellKey,
  pruneCellStyles,
  tableCellDefaults,
  tableCellExists,
  tableCellKey,
  tableCellOverrides,
  withTableCellStyle,
  withoutTableCellStyle,
} from './tag-table.utils'
import { resolveTextStyle } from './text-style.utils'

const t = i18n.t.bind(i18n)

describe('tag table model', () => {
  it('reads older tables whose rows store text by column key', () => {
    const model = tagTableModel({ rows: [{ machine: 'Bơm 1', status: 'Chạy', value: 12 }] }, t)
    expect(model.isSample).toBe(false)
    expect(model.columns.map((column) => column.id)).toEqual(['machine', 'status', 'value'])
    expect(model.rows).toEqual([
      { id: 'r1', cells: { machine: { text: 'Bơm 1' }, status: { text: 'Chạy' }, value: { text: '12' } } },
    ])
  })

  it('shows sample rows until the table stores rows of its own', () => {
    expect(tagTableModel({}, t).isSample).toBe(true)
    const stored = tagTableModel({ columns: [{ id: 'c1', label: 'Tên', kind: 'text' }] }, t)
    expect(stored).toMatchObject({ isSample: false, rows: [] })
  })

  it('round-trips columns and rows and drops invalid or duplicate ids', () => {
    const config = {
      columns: [
        { id: 'c1', label: 'Thiết bị', kind: 'text' },
        { id: 'c1', label: 'Duplicate' },
        { id: 'bad_id', label: 'Invalid' },
        { id: 'v1', label: 'Nhiệt độ', kind: 'value', align: 'center' },
      ],
      rows: [{ id: 'r1', cells: { c1: { text: 'Lò 1' }, v1: { text: '' } } }],
    }
    const model = tagTableModel(config, t)
    expect(model.columns).toEqual([
      { id: 'c1', label: 'Thiết bị', kind: 'text' },
      { id: 'v1', label: 'Nhiệt độ', kind: 'value', align: 'center' },
    ])
    expect(tagTableConfig(model)).toEqual({
      columns: model.columns,
      rows: [{ id: 'r1', cells: { c1: { text: 'Lò 1' } } }],
    })
  })
})

describe('cell bindings', () => {
  const widgetId = 'w1'

  it('names cell bindings so the screen document accepts them as props', () => {
    const property = cellBindingProperty('r1', 'v1')
    expect(property).toMatch(/^[a-zA-Z_][a-zA-Z0-9_]{0,59}$/)
    expect(parseCellBindingProperty(property)).toEqual({ rowId: 'r1', columnId: 'v1' })
    expect(parseCellBindingProperty('value')).toBeUndefined()
  })

  it('binds, retargets with the same format, and unbinds one cell', () => {
    let bindings: WidgetBinding[] = [{ property: 'visible', tagId: 'tag-visible' }]
    bindings = bindCell(bindings, widgetId, 'r1', 'v1', 'tag-a')
    bindings = setCellFormat(bindings, 'r1', 'v1', '{value} °C')
    bindings = bindCell(bindings, widgetId, 'r1', 'v1', 'tag-b')
    const cell = bindings.find((binding) => binding.property === 'cell_r1_v1')
    expect(cell).toMatchObject({ tagId: 'tag-b', bindingType: 'READ', widgetId })
    expect(cellFormat(cell)).toBe('{value} °C')
    expect(cellFormat(setCellFormat(bindings, 'r1', 'v1', ' ').find((binding) => binding === cell))).toBe('')
    expect(unbindCell(bindings, 'r1', 'v1')).toEqual([{ property: 'visible', tagId: 'tag-visible' }])
  })

  it('removes bindings of deleted rows and columns only', () => {
    const bindings: WidgetBinding[] = [
      { property: 'visible', tagId: 'tag-visible' },
      { property: 'cell_r1_v1', tagId: 'a' },
      { property: 'cell_r2_v1', tagId: 'b' },
      { property: 'cell_r1_v2', tagId: 'c' },
    ]
    const model = {
      columns: [{ id: 'v1', label: 'Giá trị', kind: 'value' as const }],
      rows: [{ id: 'r1', cells: {} }],
    }
    expect(pruneCellBindings(bindings, model).map((binding) => binding.property)).toEqual(['visible', 'cell_r1_v1'])
  })
})

describe('tag list mode settings', () => {
  it('defaults to manual cells', () => {
    expect(tagTableRowSource({})).toBe('cells')
    expect(tagTableRowSource({ rowSource: 'tags' })).toBe('tags')
  })

  it('normalizes the filter, connection, columns and page size', () => {
    expect(
      tagListSettings({
        tagFilter: '  Tag0 ',
        tagDatasourceId: 'nope',
        tagColumns: ['value', 'bogus', 'name'],
        pageSize: 500,
      }),
    ).toEqual({ q: 'Tag0', columns: ['name', 'value'], pageSize: TAG_LIST_MAX_PAGE_SIZE })
    expect(tagListSettings({}).columns).toEqual(DEFAULT_TAG_LIST_COLUMNS)
  })

  it('formats readings', () => {
    expect(formatTagReading(12.3456)).toBe('12.35')
    expect(formatTagReading(7)).toBe('7.00')
    expect(formatTagReading(true)).toBe('true')
    expect(formatTagReading(undefined)).toBe('—')
  })

  it('indexes cell bindings by property, keeping the first', () => {
    const index = cellBindingIndex([
      { property: 'cell_r1_c1', tagId: 'a' },
      { property: 'cell_r1_c1', tagId: 'b' },
    ])
    expect(index.get('cell_r1_c1')?.tagId).toBe('a')
  })
})

describe('table cells as Text widgets', () => {
  const config = {
    columns: [
      { id: 'c1', label: 'Name', kind: 'text' },
      { id: 'v1', label: 'Value', kind: 'value', width: 80 },
    ],
    rows: [
      { id: 'r1', cells: { c1: { text: 'Pump' } } },
      { id: 'r2', cells: { c1: { text: 'Fan' } } },
    ],
  }

  it('builds stable cell keys from row and column ids', () => {
    expect(tableCellKey({ kind: 'header', columnId: 'c1' })).toBe('h:c1')
    expect(tableCellKey({ kind: 'body', rowId: 'r2', columnId: 'v1' })).toBe('b:r2:v1')
    expect(tableCellKey({ kind: 'tagBody', column: 'value' })).toBe('tb:value')
    expect(parseTableCellKey('b:r2:v1')).toEqual({ kind: 'body', rowId: 'r2', columnId: 'v1' })
    expect(parseTableCellKey('th:quality')).toEqual({ kind: 'tagHeader', column: 'quality' })
    expect(parseTableCellKey('b:r-1:v1')).toBeUndefined()
    expect(parseTableCellKey('tb:secret')).toBeUndefined()
  })

  it('keeps column widths and knows which cells exist', () => {
    expect(tagTableModel(config, t).columns[1].width).toBe(80)
    expect(tableCellExists(config, { kind: 'body', rowId: 'r2', columnId: 'v1' }, t)).toBe(true)
    expect(tableCellExists(config, { kind: 'body', rowId: 'r9', columnId: 'v1' }, t)).toBe(false)
    expect(tableCellExists(config, { kind: 'tagBody', column: 'value' }, t)).toBe(false)
  })

  it('stores only the overrides of a cell and resets them', () => {
    const styles = withTableCellStyle(config, 'b:r1:c1', { fontWeight: 700, color: '#ff0000', ignored: 1 })
    expect(styles).toEqual({ 'b:r1:c1': { fontWeight: 700, color: '#ff0000' } })
    const next = { ...config, cellStyles: styles }
    expect(tableCellOverrides(next, 'b:r1:c1')).toEqual({ fontWeight: 700, color: '#ff0000' })
    // `undefined` removes one override; removing the last one removes the cell entry.
    expect(withTableCellStyle(next, 'b:r1:c1', { color: undefined })).toEqual({ 'b:r1:c1': { fontWeight: 700 } })
    expect(withoutTableCellStyle(next, 'b:r1:c1')).toEqual({})
  })

  it('resolves a cell style from the table defaults and the overrides', () => {
    const table = { ...config, fontSize: 14, headerColor: '#123456' }
    expect(resolveTextStyle({}, tableCellDefaults(table, true, 'right'))).toMatchObject({
      fontSize: 14,
      fontWeight: 600,
      align: 'right',
      color: '#123456',
      ellipsis: true,
    })
    expect(resolveTextStyle({ fontSize: 20, align: 'center' }, tableCellDefaults(table, false))).toMatchObject({
      fontSize: 20,
      fontWeight: 400,
      align: 'center',
    })
  })

  it('drops the styles of removed rows and columns but keeps the rest', () => {
    const next = {
      ...config,
      cellStyles: {
        'h:c1': { fontWeight: 700 },
        'b:r2:c1': { color: '#000' },
        'h:gone': { color: '#111' },
        'tb:value': { fontSize: 9 },
      },
    }
    const model = tagTableModel({ ...next, rows: [config.rows[0]] }, t)
    expect(pruneCellStyles(next, model)).toEqual({ 'h:c1': { fontWeight: 700 }, 'tb:value': { fontSize: 9 } })
  })

  it('keeps cell styles and bindings when rows are reordered', () => {
    const next = { ...config, cellStyles: { 'b:r2:c1': { color: '#000' } } }
    const model = tagTableModel(next, t)
    const reordered = { ...next, ...tagTableConfig({ ...model, rows: [...model.rows].reverse() }) }
    expect(tableCellOverrides(reordered, 'b:r2:c1')).toEqual({ color: '#000' })
    expect(pruneCellStyles(reordered, tagTableModel(reordered, t))).toEqual(next.cellStyles)
  })
})
