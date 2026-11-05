import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import type { DatabaseSync } from 'node:sqlite';
import type {
  RuntimeColumnSchemaDto,
  RuntimeDataQueryDto,
  RuntimeDataRowsDto,
} from './dto/runtime-data.dto';

export const IDENTIFIER_PATTERN = /^(?!sqlite_)[A-Za-z_][A-Za-z0-9_]{0,63}$/i;
export const SECRET_COLUMN = /(^|_)hash$/i;
export const COLUMN_TYPES = [
  'INTEGER',
  'REAL',
  'TEXT',
  'BLOB',
  'NUMERIC',
] as const;
export function assertIdentifier(name: string): void {
  if (typeof name !== 'string' || !IDENTIFIER_PATTERN.test(name))
    throw new BadRequestException('Invalid table or column name');
}
/** Existing script-created tables may use names outside the creation pattern. */
export function assertExistingTableName(name: string): void {
  if (
    typeof name !== 'string' ||
    !name.length ||
    name.length > 256 ||
    name.includes('\0')
  )
    throw new BadRequestException('Invalid existing table name');
}
export function quoteIdentifier(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

export function tableSchema(db: DatabaseSync, table: string) {
  assertExistingTableName(table);
  const entry = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name = ? COLLATE NOCASE AND name NOT GLOB 'sqlite_*'",
    )
    .get(table);
  if (!entry) throw new NotFoundException('Runtime table not found');
  const name = String(entry.name);
  const raw = db.prepare(`PRAGMA table_xinfo(${quoteIdentifier(name)})`).all();
  const schema: RuntimeColumnSchemaDto[] = raw
    .filter((c) => c.hidden !== 1)
    .map((c) => ({
      name: String(c.name),
      type: String(c.type),
      notNull: Boolean(c.notnull),
      primaryKey: Number(c.pk) > 0,
      defaultValue: c.dflt_value === null ? null : String(c.dflt_value),
    }));
  const withoutRowId = db
    .prepare('PRAGMA table_list')
    .all()
    .some((t) => t.schema === 'main' && t.name === name && t.wr === 1);
  const names = new Set(raw.map((c) => String(c.name).toLowerCase()));
  // These aliases expose the real rowid even if a user column shadows another alias.
  let rowId = ['_rowid_', 'rowid', 'oid'].find((alias) => !names.has(alias));
  if (!rowId && !withoutRowId) {
    const pk = schema.filter((c) => c.primaryKey);
    // Confirm the column actually aliases rowid (INTEGER PRIMARY KEY DESC does not).
    const hasPkIndex = db
      .prepare(`PRAGMA index_list(${quoteIdentifier(name)})`)
      .all()
      .some((i) => i.origin === 'pk');
    if (
      pk.length === 1 &&
      pk[0].type.toUpperCase() === 'INTEGER' &&
      !hasPkIndex
    )
      rowId = pk[0].name;
  }
  return {
    name,
    schema,
    rowId: withoutRowId ? undefined : rowId,
    generated: new Set(
      raw
        .filter((c) => Number(c.hidden) > 1)
        .map((c) => String(c.name).toLowerCase()),
    ),
  };
}
export function assertEditable(info: ReturnType<typeof tableSchema>): string {
  if (!info.rowId) throw new ConflictException('Table is not editable');
  return quoteIdentifier(info.rowId);
}
export function readTableRows(
  db: DatabaseSync,
  table: string,
  query: RuntimeDataQueryDto,
): RuntimeDataRowsDto {
  const info = tableSchema(db, table);
  const schema = info.schema.filter((c) => !SECRET_COLUMN.test(c.name));
  const columns = schema.map((c) => c.name);
  let alias = '__runtime_row_id';
  while (info.schema.some((c) => c.name.toLowerCase() === alias)) alias += '_';
  const selection = [
    info.rowId
      ? `${quoteIdentifier(info.rowId)} AS ${quoteIdentifier(alias)}`
      : `NULL AS ${quoteIdentifier(alias)}`,
    ...columns.map(quoteIdentifier),
  ].join(', ');
  const order = columns.includes('created_at')
    ? ` ORDER BY "created_at" DESC${columns.includes('id') ? ', "id" DESC' : ''}`
    : info.rowId
      ? ` ORDER BY ${quoteIdentifier(info.rowId)}`
      : '';
  const rows = db
    .prepare(
      `SELECT ${selection} FROM ${quoteIdentifier(info.name)}${order} LIMIT ? OFFSET ?`,
    )
    .all(query.limit, query.offset);
  return {
    columns,
    rows: rows.map((row) => columns.map((c) => row[c])),
    total: Number(
      db
        .prepare(`SELECT count(*) AS count FROM ${quoteIdentifier(info.name)}`)
        .get()!.count,
    ),
    rowIds: rows.map((row) =>
      row[alias] === null ? null : Number(row[alias]),
    ),
    editable: Boolean(info.rowId),
    schema,
  };
}

/** SQLite cannot bind DDL DEFAULT expressions. Let SQLite quote a bound literal;
 * never insert a caller's value/expression directly into SQL text. */
export function defaultLiteral(
  db: DatabaseSync,
  value: string | number | null,
): string {
  if (typeof value === 'string' && value.includes('\0'))
    throw new BadRequestException('Default value cannot contain NUL');
  const literalValue =
    typeof value === 'number' && Number.isSafeInteger(value)
      ? BigInt(value)
      : value;
  return String(
    db.prepare('SELECT quote(?) AS literal').get(literalValue)!.literal,
  );
}
export function sqliteRequest<T>(fn: () => T): T {
  try {
    return fn();
  } catch (error) {
    if (error instanceof HttpException) throw error;
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'ERR_SQLITE_ERROR'
    ) {
      const message =
        'message' in error && typeof error.message === 'string'
          ? error.message
          : 'SQLite operation failed';
      if (
        /UNIQUE constraint|PRIMARY KEY constraint|already exists/i.test(message)
      )
        throw new ConflictException(message);
      throw new BadRequestException(message);
    }
    throw error;
  }
}
