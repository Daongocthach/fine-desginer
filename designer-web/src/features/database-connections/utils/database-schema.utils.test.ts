import { describe, expect, it } from 'vitest'
import type { DatabaseSchemaTable } from '../types'
import { filterSchemaTables, tableSelectQuery } from './database-schema.utils'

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

describe('tableSelectQuery', () => {
  it.each([
    ['POSTGRESQL', 'SELECT * FROM "public"."tank" LIMIT 100;'],
    ['MYSQL', 'SELECT * FROM `public`.`tank` LIMIT 100;'],
    ['SQL_SERVER', 'SELECT TOP (100) * FROM [public].[tank];'],
  ] as const)('generates a bounded SELECT for %s', (type, sql) => {
    expect(tableSelectQuery(tables[0], type, 100)).toBe(sql)
  })

  it('escapes schema and table identifiers independently', () => {
    expect(tableSelectQuery({ schema: 'my"schema', name: 'a.b"; DROP TABLE x;--' }, 'POSTGRESQL', 500)).toBe(
      'SELECT * FROM "my""schema"."a.b""; DROP TABLE x;--" LIMIT 500;',
    )
    expect(tableSelectQuery({ schema: 'a`b', name: 'x`y' }, 'MYSQL', 100)).toBe(
      'SELECT * FROM `a``b`.`x``y` LIMIT 100;',
    )
    expect(tableSelectQuery({ schema: 'a]b', name: 'x]y' }, 'SQL_SERVER', 100)).toBe(
      'SELECT TOP (100) * FROM [a]]b].[x]]y];',
    )
  })
})
