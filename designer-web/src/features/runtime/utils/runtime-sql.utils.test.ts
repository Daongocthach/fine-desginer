import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeSchemaTable } from '../types/runtime.types'
import {
  addSqlHistory,
  clearSqlHistory,
  exportSqlResultsToCsv,
  formatSqlCell,
  generateSqlScript,
  quoteSqlIdentifier,
  getSqlHistory,
  isDangerousSql,
} from './runtime-sql.utils'

describe('isDangerousSql', () => {
  it('detects DROP, DELETE, UPDATE, ALTER statements', () => {
    expect(isDangerousSql('DROP TABLE users;')).toBe(true)
    expect(isDangerousSql('drop table users;')).toBe(true)
    expect(isDangerousSql('DELETE FROM orders WHERE id = 1;')).toBe(true)
    expect(isDangerousSql('UPDATE config SET value = 1;')).toBe(true)
    expect(isDangerousSql('ALTER TABLE logs ADD COLUMN created_at TEXT;')).toBe(true)
  })

  it('returns false for safe statements', () => {
    expect(isDangerousSql('SELECT * FROM users;')).toBe(false)
    expect(isDangerousSql('INSERT INTO users (name) VALUES ("test");')).toBe(false)
    expect(isDangerousSql('PRAGMA table_info("users");')).toBe(false)
  })

  it('ignores keywords inside comments or strings', () => {
    expect(isDangerousSql("SELECT * FROM users WHERE note = 'Please do not DROP this';")).toBe(false)
    expect(isDangerousSql('-- DROP TABLE users;\nSELECT 1;')).toBe(false)
    expect(isDangerousSql('/* UPDATE accounts SET balance = 0 */ SELECT 1;')).toBe(false)
  })

  it('handles empty or whitespace strings', () => {
    expect(isDangerousSql('')).toBe(false)
    expect(isDangerousSql('   \n  ')).toBe(false)
  })
})

describe('formatSqlCell', () => {
  it('formats null and undefined as NULL', () => {
    expect(formatSqlCell(null)).toEqual({ isNull: true, text: 'NULL' })
    expect(formatSqlCell(undefined)).toEqual({ isNull: true, text: 'NULL' })
  })

  it('formats strings, numbers, booleans, and objects', () => {
    expect(formatSqlCell('')).toEqual({ isNull: false, text: '' })
    expect(formatSqlCell('hello')).toEqual({ isNull: false, text: 'hello' })
    expect(formatSqlCell(42)).toEqual({ isNull: false, text: '42' })
    expect(formatSqlCell(true)).toEqual({ isNull: false, text: 'true' })
    expect(formatSqlCell({ a: 1 })).toEqual({ isNull: false, text: '{"a":1}' })
  })
})

describe('exportSqlResultsToCsv', () => {
  it('exports simple rows', () => {
    const columns = ['id', 'name', 'status']
    const rows = [
      [1, 'Alice', 'active'],
      [2, 'Bob', null],
    ]
    const csv = exportSqlResultsToCsv(columns, rows)
    expect(csv).toBe('id,name,status\r\n1,Alice,active\r\n2,Bob,')
  })

  it('escapes quotes, commas and newlines', () => {
    const columns = ['id', 'quote']
    const rows = [[1, 'He said, "Hello\nWorld"']]
    const csv = exportSqlResultsToCsv(columns, rows)
    expect(csv).toBe('id,quote\r\n1,"He said, ""Hello\nWorld"""')
  })
})

describe('generateSqlScript', () => {
  const table: RuntimeSchemaTable = {
    name: 'users',
    rowCount: 10,
    columns: [
      { name: 'id', type: 'INTEGER', primaryKey: true, notNull: true, defaultValue: null },
      { name: 'username', type: 'TEXT', primaryKey: false, notNull: true, defaultValue: null },
      { name: 'role', type: 'TEXT', primaryKey: false, notNull: false, defaultValue: "'operator'" },
    ],
  }

  it('generates SELECT and SELECT_100', () => {
    expect(generateSqlScript('SELECT_100', { table })).toBe('SELECT * FROM "users" LIMIT 100;')
    expect(generateSqlScript('SELECT', { table })).toBe('SELECT "id", "username", "role" FROM "users";')
  })

  it('generates COUNT query', () => {
    expect(generateSqlScript('COUNT', { table })).toBe('SELECT count(*) AS total_rows FROM "users";')
  })

  it('generates INSERT query skipping auto-increment int PK', () => {
    const script = generateSqlScript('INSERT', { table })
    expect(script).toContain('INSERT INTO "users" ("username", "role")')
    expect(script).toContain("VALUES (NULL, 'operator');")
  })

  it('generates UPDATE and DELETE scripts with PK', () => {
    const updateScript = generateSqlScript('UPDATE', { table })
    expect(updateScript).toContain('UPDATE "users"')
    expect(updateScript).toContain('WHERE "id" = ?;')

    const deleteScript = generateSqlScript('DELETE', { table })
    expect(deleteScript).toBe('DELETE FROM "users"\nWHERE "id" = ?;')
  })

  it('generates CREATE TABLE script', () => {
    const createScript = generateSqlScript('CREATE_TABLE', { table })
    expect(createScript).toContain('CREATE TABLE "users" (')
    expect(createScript).toContain('"id" INTEGER PRIMARY KEY NOT NULL')
    expect(createScript).toContain('"username" TEXT NOT NULL')
    expect(createScript).toContain('"role" TEXT DEFAULT \'operator\'')
  })

  it('generates ALTER TABLE scripts', () => {
    expect(generateSqlScript('ADD_COLUMN', { table })).toBe('ALTER TABLE "users" ADD COLUMN "new_column" TEXT;')
    expect(generateSqlScript('RENAME_TABLE', { table })).toBe('ALTER TABLE "users" RENAME TO "users_new";')
    expect(generateSqlScript('RENAME_COLUMN', { table, columnName: 'username' })).toBe(
      'ALTER TABLE "users" RENAME COLUMN "username" TO "username_new";',
    )
  })
})

describe('quoteSqlIdentifier', () => {
  it('doubles embedded double quotes', () => {
    expect(quoteSqlIdentifier('users')).toBe('"users"')
    expect(quoteSqlIdentifier('a"b')).toBe('"a""b"')
  })

  it('quotes table and column names in generated scripts', () => {
    const table = { name: 'odd"name', columns: [] }
    expect(generateSqlScript('SELECT_100', { table })).toBe('SELECT * FROM "odd""name" LIMIT 100;')
    expect(generateSqlScript('RENAME_TABLE', { table })).toBe('ALTER TABLE "odd""name" RENAME TO "odd""name_new";')
  })
})

describe('SQL History', () => {
  const projectId = 'proj-test-123'

  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
    })
  })

  it('stores and retrieves queries up to 50 items', () => {
    expect(getSqlHistory(projectId)).toEqual([])

    addSqlHistory(projectId, 'SELECT 1;')
    addSqlHistory(projectId, 'SELECT 2;')
    expect(getSqlHistory(projectId)).toEqual(['SELECT 2;', 'SELECT 1;'])

    // Duplicate puts it at the top
    addSqlHistory(projectId, 'SELECT 1;')
    expect(getSqlHistory(projectId)).toEqual(['SELECT 1;', 'SELECT 2;'])

    clearSqlHistory(projectId)
    expect(getSqlHistory(projectId)).toEqual([])
  })
})
