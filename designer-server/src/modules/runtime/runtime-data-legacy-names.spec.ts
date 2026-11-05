import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import { RuntimeDataEditService } from './runtime-data-edit.service';
import { RuntimeDataService } from './runtime-data.service';
import { quoteIdentifier } from './runtime-sql.utils';

const PROJECT = '10000000-0000-4000-8000-000000000001';
const USER: AuthUser = {
  id: PROJECT,
  username: 'admin',
  role: 'ADMIN',
  sessionId: PROJECT,
};
const PAGE = { offset: 0, limit: 50 };
describe('existing runtime table and column names', () => {
  let root: string,
    store: RuntimeStoreService,
    edit: RuntimeDataEditService,
    read: RuntimeDataService;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'runtime-legacy-names-'));
    store = new RuntimeStoreService(
      new ConfigService({ RUNTIME_DATA_DIR: root }),
    );
    edit = new RuntimeDataEditService(store);
    read = new RuntimeDataService(store);
  });
  afterEach(async () => {
    await store.onApplicationShutdown();
    rmSync(root, { recursive: true, force: true });
  });

  it.each(['my-log', 'Nhật ký', 'quoted"table', 'x'.repeat(256)])(
    'reads and edits script-created table %s using its schema',
    async (table) => {
      await store.withDatabase(PROJECT, (db) =>
        db.exec(
          `CREATE TABLE ${quoteIdentifier(table)} ("giá-trị" TEXT, "quoted""column" INTEGER, "token_hash" TEXT)`,
        ),
      );
      expect(
        await edit.insertRow(
          PROJECT,
          table,
          { values: { 'giá-trị': "'); DROP TABLE x; --", 'quoted"column': 7 } },
          USER,
        ),
      ).toEqual({ rowId: 1 });
      expect(await read.rows(PROJECT, table, PAGE)).toMatchObject({
        columns: ['giá-trị', 'quoted"column'],
        rows: [["'); DROP TABLE x; --", 7]],
        rowIds: [1],
        editable: true,
        total: 1,
      });
      await edit.updateRow(
        PROJECT,
        table,
        1,
        { values: { 'giá-trị': 'updated' } },
        USER,
      );
      expect((await read.rows(PROJECT, table, PAGE)).rows[0][0]).toBe(
        'updated',
      );
      await edit.addColumn(
        PROJECT,
        table,
        { name: 'new_column', type: 'TEXT' },
        USER,
      );
      await expect(
        edit.addColumn(
          PROJECT,
          table,
          { name: 'new-column', type: 'TEXT' },
          USER,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        edit.insertRow(
          PROJECT,
          table,
          { values: { 'unknown-column': 1 } },
          USER,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        edit.updateRow(
          PROJECT,
          table,
          1,
          { values: { token_hash: 'secret' } },
          USER,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      await edit.deleteRow(PROJECT, table, 1, USER);
      expect((await read.rows(PROJECT, table, PAGE)).rows).toEqual([]);
      await edit.dropTable(PROJECT, table, USER);
      await expect(read.rows(PROJECT, table, PAGE)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    },
  );

  it.each(['', 'x'.repeat(257), 'bad\0name', null, 42])(
    'rejects invalid existing name %s without creating a database',
    async (value) => {
      const table = value as string;
      const operations = [
        () => read.rows(PROJECT, table, PAGE),
        () => edit.dropTable(PROJECT, table, USER),
        () =>
          edit.addColumn(PROJECT, table, { name: 'valid', type: 'TEXT' }, USER),
        () => edit.insertRow(PROJECT, table, { values: {} }, USER),
        () => edit.updateRow(PROJECT, table, 1, { values: {} }, USER),
        () => edit.deleteRow(PROJECT, table, 1, USER),
      ];
      for (const operation of operations)
        await expect(operation()).rejects.toBeInstanceOf(BadRequestException);
      expect(store.exists(PROJECT)).toBe(false);
    },
  );

  it('still looks up names in sqlite_master and excludes SQLite internals', async () => {
    await store.withDatabase(PROJECT, (db) =>
      db.exec('CREATE TABLE items (id INTEGER PRIMARY KEY AUTOINCREMENT)'),
    );
    for (const table of [
      'missing-table',
      'items; DROP TABLE items',
      'sqlite_sequence',
    ]) {
      await expect(read.rows(PROJECT, table, PAGE)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(edit.dropTable(PROJECT, table, USER)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    }
    expect((await read.info(PROJECT)).tables).toEqual([
      { name: 'items', rowCount: 0 },
    ]);
  });
});
