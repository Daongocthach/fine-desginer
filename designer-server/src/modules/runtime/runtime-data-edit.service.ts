import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { plainToInstance, type ClassConstructor } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { DatabaseSync } from 'node:sqlite';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { AuditService } from '../audit/audit.service';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import {
  RuntimeAddColumnDto,
  RuntimeCreateColumnDto,
  RuntimeCreateTableDto,
  RuntimeRowValuesDto,
} from './dto/runtime-data.dto';
import {
  assertEditable,
  assertIdentifier,
  assertExistingTableName,
  defaultLiteral,
  quoteIdentifier,
  SECRET_COLUMN,
  sqliteRequest,
  tableSchema,
} from './runtime-sql.utils';

@Injectable()
export class RuntimeDataEditService {
  constructor(
    private readonly store: RuntimeStoreService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async createTable(
    projectId: string,
    input: RuntimeCreateTableDto,
    user: AuthUser,
  ) {
    const dto = checked(RuntimeCreateTableDto, input);
    return this.mutate(projectId, true, 'table.create', user, (db) => {
      if (
        db
          .prepare('SELECT 1 FROM sqlite_master WHERE name = ? COLLATE NOCASE')
          .get(dto.name)
      )
        throw new ConflictException('Table already exists');
      const primary = dto.columns.filter((c) => c.primaryKey);
      const inlinePrimary =
        primary.length === 1 && primary[0].type === 'INTEGER';
      const definitions = dto.columns.map((c) =>
        this.columnSql(db, c, inlinePrimary && Boolean(c.primaryKey)),
      );
      if (primary.length && !inlinePrimary)
        definitions.push(
          `PRIMARY KEY (${primary.map((c) => quoteIdentifier(c.name)).join(', ')})`,
        );
      db.exec(
        `CREATE TABLE ${quoteIdentifier(dto.name)} (${definitions.join(', ')})`,
      );
      return { target: dto.name, result: { name: dto.name, rowCount: 0 } };
    });
  }

  async dropTable(
    projectId: string,
    table: string,
    user: AuthUser,
  ): Promise<void> {
    assertExistingTableName(table);
    await this.mutate(projectId, false, 'table.drop', user, (db) => {
      const info = tableSchema(db, table);
      db.exec(`DROP TABLE ${quoteIdentifier(info.name)}`);
      return { target: info.name, result: undefined };
    });
  }

  async addColumn(
    projectId: string,
    table: string,
    input: RuntimeAddColumnDto,
    user: AuthUser,
  ): Promise<void> {
    assertExistingTableName(table);
    const dto = checked(RuntimeAddColumnDto, input);
    if (
      dto.notNull &&
      (dto.defaultValue === undefined || dto.defaultValue === null)
    )
      throw new BadRequestException(
        'A NOT NULL column requires a non-null defaultValue',
      );
    await this.mutate(projectId, false, 'column.add', user, (db) => {
      const info = tableSchema(db, table);
      if (
        info.schema.some((c) => c.name.toLowerCase() === dto.name.toLowerCase())
      )
        throw new ConflictException('Column already exists');
      db.exec(
        `ALTER TABLE ${quoteIdentifier(info.name)} ADD COLUMN ${this.columnSql(db, dto)}`,
      );
      return { target: info.name, result: undefined };
    });
  }

  async insertRow(
    projectId: string,
    table: string,
    input: RuntimeRowValuesDto,
    user: AuthUser,
  ) {
    assertExistingTableName(table);
    const dto = checked(RuntimeRowValuesDto, input);
    return this.mutate(projectId, false, 'row.insert', user, (db) => {
      const info = tableSchema(db, table);
      const rowIdColumn = assertEditable(info);
      const entries = this.values(info, dto.values);
      const sql = entries.length
        ? `(${entries.map(([key]) => quoteIdentifier(key)).join(', ')}) VALUES (${entries.map(() => '?').join(', ')})`
        : 'DEFAULT VALUES';
      const row = db
        .prepare(
          `INSERT INTO ${quoteIdentifier(info.name)} ${sql} RETURNING ${rowIdColumn} AS id`,
        )
        .get(...entries.map(([, value]) => value));
      const rowId = safeRowId(row!.id);
      return { target: `${info.name}:${rowId}`, result: { rowId } };
    });
  }

  async updateRow(
    projectId: string,
    table: string,
    rowId: number,
    input: RuntimeRowValuesDto,
    user: AuthUser,
  ) {
    assertExistingTableName(table);
    safeRowId(rowId);
    const dto = checked(RuntimeRowValuesDto, input);
    return this.mutate(projectId, false, 'row.update', user, (db) => {
      const info = tableSchema(db, table);
      const rowIdColumn = assertEditable(info);
      const entries = this.values(info, dto.values);
      if (!entries.length)
        throw new BadRequestException(
          'values must contain at least one column',
        );
      const row = db
        .prepare(
          `UPDATE ${quoteIdentifier(info.name)} SET ${entries.map(([key]) => `${quoteIdentifier(key)} = ?`).join(', ')} WHERE ${rowIdColumn} = ? RETURNING ${rowIdColumn} AS id`,
        )
        .get(...entries.map(([, value]) => value), rowId);
      if (!row) throw new NotFoundException('Runtime row not found');
      return {
        target: `${info.name}:${rowId}`,
        result: { rowId: safeRowId(row.id) },
      };
    });
  }

  async deleteRow(
    projectId: string,
    table: string,
    rowId: number,
    user: AuthUser,
  ): Promise<void> {
    assertExistingTableName(table);
    safeRowId(rowId);
    await this.mutate(projectId, false, 'row.delete', user, (db) => {
      const info = tableSchema(db, table);
      const rowIdColumn = assertEditable(info);
      const result = db
        .prepare(
          `DELETE FROM ${quoteIdentifier(info.name)} WHERE ${rowIdColumn} = ?`,
        )
        .run(rowId);
      if (!result.changes) throw new NotFoundException('Runtime row not found');
      return { target: `${info.name}:${rowId}`, result: undefined };
    });
  }

  private columnSql(
    db: DatabaseSync,
    column: RuntimeAddColumnDto | RuntimeCreateColumnDto,
    primary = false,
  ) {
    assertIdentifier(column.name);
    return `${quoteIdentifier(column.name)} ${column.type}${primary ? ' PRIMARY KEY' : ''}${column.notNull ? ' NOT NULL' : ''}${column.defaultValue === undefined ? '' : ` DEFAULT ${defaultLiteral(db, column.defaultValue)}`}`;
  }

  private values(
    info: ReturnType<typeof tableSchema>,
    values: RuntimeRowValuesDto['values'],
  ) {
    const seen = new Set<string>();
    return Object.entries(values).map(([name, value]) => {
      const key = name.toLowerCase();
      if (seen.has(key))
        throw new BadRequestException(`Duplicate column: ${name}`);
      seen.add(key);
      const column = info.schema.find(
        (c) => c.name.toLowerCase() === name.toLowerCase(),
      );
      if (!column) throw new BadRequestException(`Unknown column: ${name}`);
      if (SECRET_COLUMN.test(column.name))
        throw new BadRequestException(
          `Secret column cannot be written: ${name}`,
        );
      if (info.generated.has(column.name.toLowerCase()))
        throw new BadRequestException(
          `Generated column cannot be written: ${name}`,
        );
      return [
        column.name,
        typeof value === 'boolean' ? Number(value) : value,
      ] as const;
    });
  }

  private async mutate<T>(
    projectId: string,
    create: boolean,
    action: string,
    user: AuthUser,
    fn: (db: DatabaseSync) => { target: string; result: T },
  ): Promise<T> {
    const release = await this.store.acquire(projectId);
    try {
      if (!create && !this.store.exists(projectId))
        throw new NotFoundException('Runtime table not found');
      const db = this.store.connection(projectId);
      const entry = sqliteRequest(() => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const result = fn(db);
          db.exec('COMMIT');
          return result;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      });
      this.audit?.log({
        action: `runtime_data.${action}`,
        projectId,
        userId: user.id,
        actor: user.username,
        target: entry.target,
      });
      return entry.result;
    } finally {
      release();
    }
  }
}

function checked<T extends object>(type: ClassConstructor<T>, input: T): T {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new BadRequestException('Request body must be an object');
  const dto = plainToInstance(type, input);
  const errors = validateSync(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  if (errors.length) throw new BadRequestException(errors);
  return dto;
}
function safeRowId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value))
    throw new BadRequestException('rowId must be a safe integer');
  return value;
}
