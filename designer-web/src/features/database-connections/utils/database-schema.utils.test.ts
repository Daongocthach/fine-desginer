import { describe, expect, it } from 'vitest'
import type { DatabaseSchemaTable } from '../types'
import { filterSchemaTables } from './database-schema.utils'

const tables: DatabaseSchemaTable[] = [
  {
    schema: 'public',
    name: 'tank',
    kind: 'TABLE',
    columns: [
      { name: 'id', dataType: 'integer', nullable: false },
      { name: 'level', dataType: 'double precision', nullable: true },
    ],
  },
  {
    schema: 'public',
    name: 'pump',
    kind: 'TABLE',
    columns: [{ name: 'speed_level', dataType: 'real', nullable: true }],
  },
]

describe('filterSchemaTables', () => {
  it('keeps every table and column without a term', () => {
    expect(filterSchemaTables(tables, ' ')).toHaveLength(2)
  })

  it('keeps all columns of a table whose name matches', () => {
    expect(filterSchemaTables(tables, 'TANK')).toEqual([{ table: tables[0], columns: tables[0].columns }])
  })

  it('keeps only the matching columns of other tables', () => {
    const result = filterSchemaTables(tables, 'level')
    expect(result.map((item) => [item.table.name, item.columns.map((column) => column.name)])).toEqual([
      ['tank', ['level']],
      ['pump', ['speed_level']],
    ])
  })
})
