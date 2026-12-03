import type { TFunction } from 'i18next'
import type { WidgetBinding, WidgetConfig } from '../types'
import { isRecord, recordOf } from './tag-table-internal.utils'
import { cellBinding, tagTableConfig, tagTableModel, type TagTableModel } from './tag-table-model.utils'
import {
  columnStyleKey,
  parseColumnStyleKey,
  parseTableCellKey,
  tableCellExists,
  tableCellKey,
  type TableColumnRef,
} from './tag-table-style.utils'

export type TableRuleOperator = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains'
export const TABLE_RULE_OPERATORS: readonly TableRuleOperator[] = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains']
export const TABLE_MAX_RULES = 10

/** "When the cell value <op> <value>, draw it with these colors"; the first matching rule wins. */
export interface TableValueRule {
  op: TableRuleOperator
  value: string
  color?: string
  background?: string
  bold?: boolean
}

function parseRule(value: unknown): TableValueRule | undefined {
  if (!isRecord(value) || !(TABLE_RULE_OPERATORS as readonly unknown[]).includes(value.op)) return undefined
  return {
    op: value.op as TableRuleOperator,
    value: typeof value.value === 'string' ? value.value : value.value === undefined ? '' : String(value.value),
    ...(typeof value.color === 'string' && value.color ? { color: value.color } : {}),
    ...(typeof value.background === 'string' && value.background ? { background: value.background } : {}),
    ...(value.bold === true ? { bold: true } : {}),
  }
}

/** Value rules of a column (`config.columnRules[<column style key>]`). */
export function columnRules(config: WidgetConfig, column: TableColumnRef | string): TableValueRule[] {
  const key = typeof column === 'string' ? column : columnStyleKey(column)
  const raw = recordOf(config.columnRules)[key]
  if (!Array.isArray(raw)) return []
  return raw
    .map(parseRule)
    .filter((rule): rule is TableValueRule => Boolean(rule))
    .slice(0, TABLE_MAX_RULES)
}

/** `columnRules` after replacing the rules of one column (an empty list removes them). */
export function withColumnRules(
  config: WidgetConfig,
  column: TableColumnRef,
  rules: readonly TableValueRule[],
): WidgetConfig {
  const next = { ...recordOf(config.columnRules) }
  const key = columnStyleKey(column)
  if (rules.length) next[key] = rules.slice(0, TABLE_MAX_RULES).map((rule) => ({ ...rule }))
  else delete next[key]
  return next
}

/** `columnRules` keeping only hand-made columns that still exist (tag list rules are kept). */
export function pruneColumnRules(config: WidgetConfig, model: TagTableModel): WidgetConfig {
  const columnIds = new Set(model.columns.map((column) => column.id))
  const result: WidgetConfig = {}
  for (const [key, value] of Object.entries(recordOf(config.columnRules))) {
    const columnId = parseColumnStyleKey(key)
    if (columnId !== undefined ? columnIds.has(columnId) : key.startsWith('tb:')) result[key] = value
  }
  return result
}

function ruleNumber(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value.trim())
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

function ruleText(value: unknown): string {
  if (value === undefined || value === null) return ''
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

/**
 * True when the cell value matches the rule. Comparisons are numeric when the
 * rule value is a number (`12.5 °C` reads as 12.5, booleans as 1/0); equality
 * of text ignores case and surrounding spaces.
 */
export function ruleMatches(rule: TableValueRule, value: unknown): boolean {
  const target = rule.value.trim()
  const targetNumber = target === '' ? Number.NaN : Number(target)
  const numeric = Number.isFinite(targetNumber)
  switch (rule.op) {
    case 'contains':
      return target !== '' && ruleText(value).toLowerCase().includes(target.toLowerCase())
    case 'eq':
    case 'neq': {
      const actual = ruleNumber(value)
      const equal =
        numeric && actual !== undefined
          ? actual === targetNumber
          : ruleText(value).trim().toLowerCase() === target.toLowerCase()
      return rule.op === 'eq' ? equal : !equal
    }
    default: {
      const actual = ruleNumber(value)
      if (!numeric || actual === undefined) return false
      if (rule.op === 'gt') return actual > targetNumber
      if (rule.op === 'gte') return actual >= targetNumber
      if (rule.op === 'lt') return actual < targetNumber
      return actual <= targetNumber
    }
  }
}

export function matchColumnRule(rules: readonly TableValueRule[], value: unknown): TableValueRule | undefined {
  return rules.find((rule) => ruleMatches(rule, value))
}

/** Text style keys a matching rule sets on the cell. */
export function ruleTextStyle(rule: TableValueRule | undefined): WidgetConfig {
  if (!rule) return {}
  return {
    ...(rule.color ? { color: rule.color } : {}),
    ...(rule.background ? { background: rule.background } : {}),
    ...(rule.bold ? { fontWeight: 700 } : {}),
  }
}

/* -------------------------------------------------------------------------
 * Cell text editing and keyboard navigation (hand-made tables)
 * ------------------------------------------------------------------------- */

/** True when the cell text can be typed on the canvas (headers and body cells without a tag). */
export function isTableCellTextEditable(
  config: WidgetConfig,
  bindings: readonly WidgetBinding[] | undefined,
  key: string,
  t: TFunction,
): boolean {
  const ref = parseTableCellKey(key)
  if (!ref || (ref.kind !== 'header' && ref.kind !== 'body') || !tableCellExists(config, ref, t)) return false
  return ref.kind === 'header' || !cellBinding(bindings ?? [], ref.rowId, ref.columnId)?.tagId
}

/** Text of a header (column name) or body cell of a hand-made table. */
export function tableCellText(config: WidgetConfig, key: string, t: TFunction): string {
  const ref = parseTableCellKey(key)
  if (!ref || (ref.kind !== 'header' && ref.kind !== 'body')) return ''
  const model = tagTableModel(config, t)
  if (ref.kind === 'header') return model.columns.find((column) => column.id === ref.columnId)?.label ?? ''
  return model.rows.find((row) => row.id === ref.rowId)?.cells[ref.columnId]?.text ?? ''
}

/** Config after typing `text` into a header or body cell (undefined for other cells). */
export function withTableCellText(
  config: WidgetConfig,
  key: string,
  text: string,
  t: TFunction,
): WidgetConfig | undefined {
  const ref = parseTableCellKey(key)
  if (!ref || (ref.kind !== 'header' && ref.kind !== 'body')) return undefined
  const model = tagTableModel(config, t)
  if (ref.kind === 'header') {
    return {
      ...config,
      ...tagTableConfig({
        ...model,
        columns: model.columns.map((column) => (column.id === ref.columnId ? { ...column, label: text } : column)),
      }),
    }
  }
  return {
    ...config,
    ...tagTableConfig({
      ...model,
      rows: model.rows.map((row) =>
        row.id === ref.rowId ? { ...row, cells: { ...row.cells, [ref.columnId]: { text } } } : row,
      ),
    }),
  }
}

export type TableCellMove = 'next' | 'prev' | 'down' | 'up'

/**
 * Key of the neighbour cell of a hand-made table (header row first): Tab
 * order for `next`/`prev` (wrapping to the next/previous row), the same
 * column for `down`/`up`. Undefined past the first or last cell.
 */
export function adjacentTableCell(config: WidgetConfig, key: string, move: TableCellMove, t: TFunction) {
  const ref = parseTableCellKey(key)
  if (!ref || (ref.kind !== 'header' && ref.kind !== 'body')) return undefined
  const model = tagTableModel(config, t)
  const columnIndex = model.columns.findIndex((column) => column.id === ref.columnId)
  // Row -1 is the header row.
  const rowIndex = ref.kind === 'header' ? -1 : model.rows.findIndex((row) => row.id === ref.rowId)
  if (columnIndex < 0 || (ref.kind === 'body' && rowIndex < 0)) return undefined
  const width = model.columns.length
  let row = rowIndex
  let column = columnIndex
  if (move === 'down') row += 1
  else if (move === 'up') row -= 1
  else {
    const flat = (rowIndex + 1) * width + columnIndex + (move === 'next' ? 1 : -1)
    row = Math.floor(flat / width) - 1
    column = ((flat % width) + width) % width
  }
  if (row < -1 || row >= model.rows.length) return undefined
  const columnId = model.columns[column].id
  return row === -1
    ? tableCellKey({ kind: 'header', columnId })
    : tableCellKey({ kind: 'body', rowId: model.rows[row].id, columnId })
}
