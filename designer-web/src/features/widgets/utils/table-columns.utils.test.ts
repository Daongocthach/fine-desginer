import { describe, expect, it } from 'vitest'
import i18n from '@/i18n/config'
import type { DesignerWidget } from '../types'
import {
  addTableRowsFromTags,
  insertTableColumn,
  insertTableRow,
  isMultiCellPaste,
  parseClipboardGrid,
  pasteTableGrid,
  removeTableColumn,
} from './table-edit.utils'
import {
  adjacentTableCell,
  columnFill,
  columnRules,
  isTableCellTextEditable,
  matchColumnRule,
  pruneCellStyles,
  ruleMatches,
  tableBodyCellBase,
  tagTableModel,
  withColumnAlign,
  withColumnRules,
  withColumnWidth,
  withTableCellText,
  type TableValueRule,
} from './tag-table.utils'

const t = i18n.t

const table: DesignerWidget = {
  id: 'w1',
  type: 'TAG_TABLE',
  x: 0,
  y: 0,
  width: 400,
  height: 200,
  rotation: 0,
  zIndex: 0,
  config: {
    columns: [
      { id: 'c1', label: 'Thiết bị', kind: 'text' },
      { id: 'v1', label: 'Nhiệt độ', kind: 'value' },
      { id: 'u1', label: 'Đơn vị', kind: 'text', fill: 'unit' },
    ],
    rows: [
      { id: 'r1', cells: { c1: { text: 'Lò 1' } } },
      { id: 'r2', cells: { c1: { text: 'Lò 2' } } },
    ],
    cellStyles: {
      'h:v1': { align: 'center', fontWeight: 700 },
      'b:r1:v1': { align: 'left' },
      'b:r2:v1': { align: 'center', color: '#ff0000' },
      'b:r1:c1': { align: 'right' },
    },
  },
  bindings: [{ property: 'cell_r1_v1', tagId: 'tag-1' }],
}

describe('column alignment', () => {
  it('aligns a whole column and drops the alignment overrides of its cells only', () => {
    const config = withColumnAlign(table.config, { mode: 'cells', columnId: 'v1' }, 'left', t)
    expect(tagTableModel(config, t).columns.find((column) => column.id === 'v1')?.align).toBe('left')
    expect(config.cellStyles).toEqual({
      'h:v1': { fontWeight: 700 },
      'b:r2:v1': { color: '#ff0000' },
      // Another column keeps its own cell alignment.
      'b:r1:c1': { align: 'right' },
    })
    expect(config.rows).toEqual(table.config.rows)
  })

  it('aligns and sizes a tag list column', () => {
    const config = { rowSource: 'tags', cellStyles: { 'tb:value': { align: 'right', color: '#111111' } } }
    const aligned = withColumnAlign(config, { mode: 'tags', column: 'value' }, 'left', t)
    expect(aligned.tagColumnAlign).toEqual({ value: 'left' })
    expect(aligned.cellStyles).toEqual({ 'tb:value': { color: '#111111' } })
    const sized = withColumnWidth(aligned, { mode: 'tags', column: 'name' }, 180, t)
    expect(sized.tagColumnWidths).toEqual({ name: 180 })
    expect(withColumnWidth(sized, { mode: 'tags', column: 'name' }, undefined, t).tagColumnWidths).toEqual({})
  })
})

describe('column style and rules', () => {
  it('starts body cells from the column style', () => {
    const config = { ...table.config, cellStyles: { 'c:v1': { color: '#00aa00', fontWeight: 600 } } }
    expect(tableBodyCellBase(config, 'c:v1', 'right')).toMatchObject({
      color: '#00aa00',
      fontWeight: 600,
      align: 'right',
    })
  })

  it('keeps column styles of existing columns when pruning', () => {
    const config = { ...table.config, cellStyles: { 'c:v1': { color: '#00aa00' }, 'c:gone': { color: '#000000' } } }
    expect(pruneCellStyles(config, tagTableModel(config, t))).toEqual({ 'c:v1': { color: '#00aa00' } })
  })

  it('matches numbers numerically and text ignoring case', () => {
    const rule = (op: TableValueRule['op'], value: string): TableValueRule => ({ op, value })
    expect(ruleMatches(rule('gt', '80'), '85.2 °C')).toBe(true)
    expect(ruleMatches(rule('gt', '80'), 79)).toBe(false)
    expect(ruleMatches(rule('lte', '0'), false)).toBe(true)
    expect(ruleMatches(rule('eq', 'running'), ' Running ')).toBe(true)
    expect(ruleMatches(rule('neq', 'Running'), 'Stopped')).toBe(true)
    expect(ruleMatches(rule('eq', '1'), true)).toBe(true)
    expect(ruleMatches(rule('contains', 'alarm'), 'High ALARM')).toBe(true)
    expect(ruleMatches(rule('gt', 'abc'), 5)).toBe(false)
  })

  it('stores rules per column and picks the first match', () => {
    const column = { mode: 'cells' as const, columnId: 'v1' }
    const rules: TableValueRule[] = [
      { op: 'gt', value: '90', color: '#ff0000', bold: true },
      { op: 'gt', value: '50', color: '#ffaa00' },
    ]
    const config = { ...table.config, columnRules: withColumnRules(table.config, column, rules) }
    expect(columnRules(config, column)).toEqual(rules)
    expect(matchColumnRule(columnRules(config, column), 95)?.color).toBe('#ff0000')
    expect(matchColumnRule(columnRules(config, column), 60)?.color).toBe('#ffaa00')
    expect(matchColumnRule(columnRules(config, column), 10)).toBeUndefined()
  })
})

describe('cell text and navigation', () => {
  it('types into headers and unbound body cells only', () => {
    expect(isTableCellTextEditable(table.config, table.bindings, 'h:v1', t)).toBe(true)
    expect(isTableCellTextEditable(table.config, table.bindings, 'b:r2:c1', t)).toBe(true)
    expect(isTableCellTextEditable(table.config, table.bindings, 'b:r1:v1', t)).toBe(false)
    expect(withTableCellText(table.config, 'h:c1', 'Máy', t)?.columns).toEqual([
      { id: 'c1', label: 'Máy', kind: 'text' },
      { id: 'v1', label: 'Nhiệt độ', kind: 'value' },
      { id: 'u1', label: 'Đơn vị', kind: 'text', fill: 'unit' },
    ])
    expect(withTableCellText(table.config, 'b:r2:c1', 'Lò 3', t)?.rows).toEqual([
      { id: 'r1', cells: { c1: { text: 'Lò 1' } } },
      { id: 'r2', cells: { c1: { text: 'Lò 3' } } },
    ])
  })

  it('moves like a spreadsheet: Tab wraps rows, Enter goes down', () => {
    expect(adjacentTableCell(table.config, 'h:u1', 'next', t)).toBe('b:r1:c1')
    expect(adjacentTableCell(table.config, 'b:r1:c1', 'prev', t)).toBe('h:u1')
    expect(adjacentTableCell(table.config, 'h:v1', 'down', t)).toBe('b:r1:v1')
    expect(adjacentTableCell(table.config, 'b:r2:v1', 'down', t)).toBeUndefined()
    expect(adjacentTableCell(table.config, 'h:c1', 'prev', t)).toBeUndefined()
  })
})

describe('table edits', () => {
  it('fills rows from tags by column fill (name, live value, unit)', () => {
    const model = tagTableModel(table.config, t)
    expect(model.columns.map((column) => columnFill(column, model.columns))).toEqual(['name', 'value', 'unit'])
    const { patch, added } = addTableRowsFromTags(table, t, [
      { id: 'tag-a', name: 'TT-101', unit: '°C' },
      { id: 'tag-b', name: 'PT-102', unit: null },
    ])
    expect(added).toBe(2)
    const rows = patch.config?.rows as Array<{ id: string; cells: Record<string, { text: string }> }>
    expect(rows).toHaveLength(4)
    expect(rows[2].cells).toEqual({ c1: { text: 'TT-101' }, u1: { text: '°C' } })
    expect(rows[3].cells).toEqual({ c1: { text: 'PT-102' } })
    expect(patch.bindings).toEqual([
      { property: 'cell_r1_v1', tagId: 'tag-1' },
      expect.objectContaining({ property: `cell_${rows[2].id}_v1`, tagId: 'tag-a', bindingType: 'READ' }),
      expect.objectContaining({ property: `cell_${rows[3].id}_v1`, tagId: 'tag-b' }),
    ])
  })

  it('inserts rows and columns at a position and removes a column with its bindings', () => {
    const row = insertTableRow(table, t, 'r1', 'before')!
    expect((row.patch.config?.rows as Array<{ id: string }>).map((item) => item.id)).toEqual([row.rowId, 'r1', 'r2'])
    const column = insertTableColumn(table, t, 'c1', 'after')!
    expect((column.patch.config?.columns as Array<{ id: string }>).map((item) => item.id)).toEqual([
      'c1',
      column.columnId,
      'v1',
      'u1',
    ])
    const removed = removeTableColumn(table, t, 'v1')!
    expect(removed.bindings).toEqual([])
    expect(removed.config?.cellStyles).toEqual({ 'b:r1:c1': { align: 'right' } })
  })

  it('pastes a spreadsheet range, adding rows as needed', () => {
    const text = 'A\t1\nB\t2\nC\t3\n'
    expect(isMultiCellPaste(text)).toBe(true)
    expect(isMultiCellPaste('one value')).toBe(false)
    expect(parseClipboardGrid(text)).toEqual([
      ['A', '1'],
      ['B', '2'],
      ['C', '3'],
    ])
    const model = pasteTableGrid(tagTableModel(table.config, t), 1, 0, parseClipboardGrid(text), 'Cột mới')
    expect(model.rows).toHaveLength(4)
    expect(model.rows[1].cells).toEqual({ c1: { text: 'A' }, v1: { text: '1' } })
    expect(model.rows[3].cells).toEqual({ c1: { text: 'C' }, v1: { text: '3' } })
    // A paste on the header row renames columns.
    const header = pasteTableGrid(tagTableModel(table.config, t), -1, 1, [['T', 'U', 'Extra']], 'Cột mới')
    expect(header.columns.map((column) => column.label)).toEqual(['Thiết bị', 'T', 'U', 'Extra'])
  })
})
