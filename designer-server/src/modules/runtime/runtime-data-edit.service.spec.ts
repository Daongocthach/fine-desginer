import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import type { AuditService } from '../audit/audit.service';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import {
  RuntimeAddColumnDto,
  RuntimeCreateTableDto,
  RuntimeRowValuesDto,
} from './dto/runtime-data.dto';
import { RuntimeDataEditService } from './runtime-data-edit.service';
import { RuntimeDataService } from './runtime-data.service';

const PROJECT = '10000000-0000-4000-8000-000000000001';
const OTHER = '10000000-0000-4000-8000-000000000002';
const USER: AuthUser = {
  id: PROJECT,
  username: 'admin',
  role: 'ADMIN',
  sessionId: PROJECT,
};
const PAGE = { offset: 0, limit: 50 };
describe('runtime SQLite editing', () => {
  let root: string,
    store: RuntimeStoreService,
    edit: RuntimeDataEditService,
    read: RuntimeDataService,
    log: jest.Mock;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'runtime-edit-'));
    store = new RuntimeStoreService(
      new ConfigService({ RUNTIME_DATA_DIR: root }),
    );
    log = jest.fn();
    edit = new RuntimeDataEditService(store, {
      log,
    } as unknown as AuditService);
    read = new RuntimeDataService(store);
  });
  afterEach(async () => {
    await store.onApplicationShutdown();
    rmSync(root, { recursive: true, force: true });
  });
  const create = () =>
    edit.createTable(
      PROJECT,
      {
        name: 'items',
        columns: [
          { name: 'id', type: 'INTEGER', primaryKey: true },
          { name: 'name', type: 'TEXT', notNull: true },
          { name: 'active', type: 'INTEGER', defaultValue: 0 },
          { name: 'token_hash', type: 'TEXT', defaultValue: 'stored-secret' },
        ],
      },
      USER,
    );

  it('creates lazily, uses INTEGER PRIMARY KEY, reads non-secret schema/rowids and audits mutations', async () => {
    expect(store.exists(PROJECT)).toBe(false);
    expect(await create()).toEqual({ name: 'items', rowCount: 0 });
    expect(
      await edit.insertRow(
        PROJECT,
        'items',
        { values: { name: "x'); DROP TABLE items; --", active: true } },
        USER,
      ),
    ).toEqual({ rowId: 1 });
    const page = await read.rows(PROJECT, 'items', PAGE);
    expect(page).toEqual({
      columns: ['id', 'name', 'active'],
      rows: [[1, "x'); DROP TABLE items; --", 1]],
      total: 1,
      rowIds: [1],
      editable: true,
      schema: [
        {
          name: 'id',
          type: 'INTEGER',
          notNull: false,
          primaryKey: true,
          defaultValue: null,
        },
        {
          name: 'name',
          type: 'TEXT',
          notNull: true,
          primaryKey: false,
          defaultValue: null,
        },
        {
          name: 'active',
          type: 'INTEGER',
          notNull: false,
          primaryKey: false,
          defaultValue: '0',
        },
      ],
    });
    expect(JSON.stringify(page)).not.toContain('secret');
    await edit.addColumn(
      PROJECT,
      'items',
      {
        name: 'description',
        type: 'TEXT',
        notNull: true,
        defaultValue: "'; DROP TABLE items; --",
      },
      USER,
    );
    expect((await read.rows(PROJECT, 'items', PAGE)).rows[0][3]).toBe(
      "'; DROP TABLE items; --",
    );
    expect(
      await edit
        .updateRow(
          PROJECT,
          'items',
          1,
          { values: { name: 'updated', active: false, description: null } },
          USER,
        )
        .catch((e) => e),
    ).toBeInstanceOf(BadRequestException);
    await edit.updateRow(
      PROJECT,
      'items',
      1,
      { values: { name: 'updated', active: false } },
      USER,
    );
    expect(
      (await read.rows(PROJECT, 'items', PAGE)).rows[0].slice(0, 3),
    ).toEqual([1, 'updated', 0]);
    await edit.deleteRow(PROJECT, 'items', 1, USER);
    await edit.dropTable(PROJECT, 'items', USER);
    expect((await read.info(PROJECT)).tables).toEqual([]);
    expect(log.mock.calls.map(([e]) => [e.action, e.target])).toEqual([
      ['runtime_data.table.create', 'items'],
      ['runtime_data.row.insert', 'items:1'],
      ['runtime_data.column.add', 'items'],
      ['runtime_data.row.update', 'items:1'],
      ['runtime_data.row.delete', 'items:1'],
      ['runtime_data.table.drop', 'items'],
    ]);
    expect(log).toHaveBeenLastCalledWith(
      expect.objectContaining({
        userId: USER.id,
        actor: 'admin',
        projectId: PROJECT,
      }),
    );
  });

  it('supports composite/non-integer primary keys and null/default inserts', async () => {
    await edit.createTable(
      PROJECT,
      {
        name: 'pairs',
        columns: [
          { name: 'a', type: 'TEXT', primaryKey: true },
          { name: 'b', type: 'INTEGER', primaryKey: true },
          { name: 'n', type: 'NUMERIC', defaultValue: null },
        ],
      },
      USER,
    );
    await edit.insertRow(
      PROJECT,
      'pairs',
      { values: { a: 'a', b: 1, n: null } },
      USER,
    );
    await expect(
      edit.insertRow(PROJECT, 'pairs', { values: { a: 'a', b: 1 } }, USER),
    ).rejects.toBeInstanceOf(ConflictException);
    await edit.createTable(
      PROJECT,
      {
        name: 'single',
        columns: [{ name: 'key', type: 'TEXT', primaryKey: true }],
      },
      USER,
    );
    await expect(
      edit.insertRow(PROJECT, 'single', { values: {} }, USER),
    ).resolves.toEqual({ rowId: 1 });
    expect(
      (await read.rows(PROJECT, 'pairs', PAGE)).schema.map((c) => c.primaryKey),
    ).toEqual([true, true, false]);
  });

  it('rejects invalid identifiers, duplicate names/types/column counts without creating a file', async () => {
    for (const name of [
      'bad-name',
      'a"',
      'a;drop',
      '1a',
      'sqlite_hidden',
      'SQLITE_hidden',
      'x'.repeat(65),
      '',
    ]) {
      await expect(
        edit.createTable(
          PROJECT,
          { name, columns: [{ name: 'a', type: 'TEXT' }] },
          USER,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    for (const columns of [
      [null],
      [{ name: 4, type: 'TEXT' }],
      [],
      Array.from({ length: 65 }, (_, i) => ({ name: `c${i}`, type: 'TEXT' })),
      [
        { name: 'x', type: 'TEXT' },
        { name: 'X', type: 'REAL' },
      ],
      [{ name: 'sqlite_col', type: 'TEXT' }],
      [{ name: 'valid', type: 'evil SQL' }],
    ]) {
      await expect(
        edit.createTable(
          PROJECT,
          { name: 'valid', columns } as RuntimeCreateTableDto,
          USER,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(store.exists(PROJECT)).toBe(false);
    expect(log).not.toHaveBeenCalled();
  });

  it('returns 409 on duplicate tables/columns and requires a non-null default for added NOT NULL columns', async () => {
    await create();
    await expect(create()).rejects.toBeInstanceOf(ConflictException);
    await expect(
      edit.createTable(
        PROJECT,
        { name: 'ITEMS', columns: [{ name: 'a', type: 'TEXT' }] },
        USER,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      edit.addColumn(PROJECT, 'items', { name: 'NAME', type: 'TEXT' }, USER),
    ).rejects.toBeInstanceOf(ConflictException);
    for (const defaultValue of [undefined, null])
      await expect(
        edit.addColumn(
          PROJECT,
          'items',
          { name: 'new_col', type: 'TEXT', notNull: true, defaultValue },
          USER,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    await edit.addColumn(
      PROJECT,
      'items',
      { name: 'optional', type: 'BLOB' },
      USER,
    );
  });

  it('rejects unknown, secret and generated columns; returns 404 for absent rows/tables', async () => {
    await create();
    for (const name of [
      'unknown',
      'token_hash',
      'TOKEN_HASH',
      'name; SELECT 1',
    ]) {
      await expect(
        edit.insertRow(PROJECT, 'items', { values: { [name]: 'x' } }, USER),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        edit.updateRow(PROJECT, 'items', 1, { values: { [name]: 'x' } }, USER),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    await expect(
      edit.updateRow(PROJECT, 'items', 1, { values: {} }, USER),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      edit.updateRow(PROJECT, 'items', 99, { values: { name: 'x' } }, USER),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      edit.deleteRow(PROJECT, 'items', 99, USER),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      edit.deleteRow(PROJECT, 'items', 1.1, USER),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(edit.dropTable(OTHER, 'missing', USER)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(store.exists(OTHER)).toBe(false);
    await store.withDatabase(PROJECT, (db) =>
      db.exec(
        'ALTER TABLE items ADD COLUMN computed TEXT GENERATED ALWAYS AS (name) VIRTUAL',
      ),
    );
    await expect(
      edit.insertRow(
        PROJECT,
        'items',
        { values: { name: 'a', computed: 'b' } },
        USER,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('reads WITHOUT ROWID tables but refuses every row edit with a clear 409', async () => {
    await store.withDatabase(PROJECT, (db) =>
      db.exec(
        "CREATE TABLE pairs (a TEXT PRIMARY KEY, value REAL) WITHOUT ROWID; INSERT INTO pairs VALUES ('x', 1.5)",
      ),
    );
    expect(await read.rows(PROJECT, 'pairs', PAGE)).toMatchObject({
      columns: ['a', 'value'],
      rows: [['x', 1.5]],
      rowIds: [null],
      editable: false,
    });
    for (const operation of [
      () => edit.insertRow(PROJECT, 'pairs', { values: { a: 'y' } }, USER),
      () => edit.updateRow(PROJECT, 'pairs', 1, { values: { value: 3 } }, USER),
      () => edit.deleteRow(PROJECT, 'pairs', 1, USER),
    ]) {
      await expect(operation()).rejects.toThrow('Table is not editable');
      await expect(operation()).rejects.toBeInstanceOf(ConflictException);
    }
    expect(log).not.toHaveBeenCalled();
  });

  it('targets the real rowid when a user column shadows rowid', async () => {
    await edit.createTable(
      PROJECT,
      {
        name: 'shadowed',
        columns: [
          { name: 'rowid', type: 'TEXT' },
          { name: '__runtime_row_id', type: 'TEXT' },
        ],
      },
      USER,
    );
    await edit.insertRow(
      PROJECT,
      'shadowed',
      { values: { rowid: 'user data', __runtime_row_id: 'alias data' } },
      USER,
    );
    expect(await read.rows(PROJECT, 'shadowed', PAGE)).toMatchObject({
      rows: [['user data', 'alias data']],
      rowIds: [1],
      editable: true,
    });
    await edit.updateRow(
      PROJECT,
      'shadowed',
      1,
      { values: { rowid: 'changed' } },
      USER,
    );
    await edit.deleteRow(PROJECT, 'shadowed', 1, USER);
    expect((await read.rows(PROJECT, 'shadowed', PAGE)).total).toBe(0);
  });

  it('maps NOT NULL, UNIQUE, CHECK, FK and strict type failures to 400/409 and rolls back', async () => {
    await store.withDatabase(PROJECT, (db) =>
      db.exec(
        `CREATE TABLE parents (id INTEGER PRIMARY KEY); CREATE TABLE constrained (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, count INTEGER CHECK(count > 0), parent INTEGER REFERENCES parents(id)) STRICT; INSERT INTO constrained (name, count) VALUES ('taken', 1)`,
      ),
    );
    for (const values of [
      { count: 1 },
      { name: 'new', count: -1 },
      { name: 'new', count: 1, parent: 123 },
      { name: 'new', count: 'not integer' },
    ] as RuntimeRowValuesDto['values'][]) {
      await expect(
        edit.insertRow(PROJECT, 'constrained', { values }, USER),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    await expect(
      edit.insertRow(
        PROJECT,
        'constrained',
        { values: { name: 'taken', count: 1 } },
        USER,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    await expect(
      edit.updateRow(
        PROJECT,
        'constrained',
        1,
        { values: { count: -1 } },
        USER,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await store.withDatabase(PROJECT, (db) =>
      db.exec(
        'INSERT INTO parents VALUES (1); UPDATE constrained SET parent=1',
      ),
    );
    await expect(
      edit.deleteRow(PROJECT, 'parents', 1, USER),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect((await read.rows(PROJECT, 'constrained', PAGE)).rows).toEqual([
      [1, 'taken', 1, 1],
    ]);
    expect(log).not.toHaveBeenCalled();
  });

  it('validates nested DTOs and value types without accepting SQL expressions/objects', async () => {
    for (const values of [
      { a: {} },
      { a: { constructor: 'invalid nested value' } },
      { a: [] },
      { a: undefined },
      { a: Number.NaN },
      { a: Infinity },
      null,
      [],
    ]) {
      const dto = plainToInstance(RuntimeRowValuesDto, { values });
      expect(await validate(dto)).not.toHaveLength(0);
    }
    const identifiers = JSON.parse(
      '{"constructor":"valid","__proto__":"also valid"}',
    ) as Record<string, string>;
    expect(
      plainToInstance(RuntimeRowValuesDto, { values: identifiers }).values,
    ).toEqual(identifiers);
    expect(
      await validate(
        plainToInstance(RuntimeRowValuesDto, {
          values: { a: true, b: null, c: 1, d: 'text' },
        }),
      ),
    ).toHaveLength(0);
    expect(
      await validate(
        plainToInstance(RuntimeCreateTableDto, {
          name: 'valid',
          columns: [{ name: 'bad-name', type: 'TEXT' }],
        }),
      ),
    ).not.toHaveLength(0);
    expect(
      await validate(
        plainToInstance(RuntimeAddColumnDto, {
          name: 'valid',
          type: 'TEXT',
          defaultValue: false,
        }),
      ),
    ).not.toHaveLength(0);
  });
});
