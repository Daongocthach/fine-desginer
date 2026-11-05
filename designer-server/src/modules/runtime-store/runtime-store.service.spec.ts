import { ConfigService } from '@nestjs/config';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { RuntimeStoreService } from './runtime-store.service';

const PROJECT = '10000000-0000-4000-8000-000000000001';
describe('empty project runtime SQLite storage', () => {
  let root: string;
  let store: RuntimeStoreService;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'empty-runtime-'));
    store = new RuntimeStoreService(
      new ConfigService({ RUNTIME_DATA_DIR: root }),
    );
  });
  afterEach(async () => {
    await store.onApplicationShutdown();
    rmSync(root, { recursive: true, force: true });
  });
  it('creates lazily, without tables, with WAL and schema version 2', async () => {
    expect(store.exists(PROJECT)).toBe(false);
    await store.withDatabase(PROJECT, (db) => {
      expect(
        db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all(),
      ).toEqual([]);
      expect(db.prepare('PRAGMA journal_mode').get()!.journal_mode).toBe('wal');
      expect(db.prepare('PRAGMA user_version').get()!.user_version).toBe(2);
    });
    expect(store.exists(PROJECT)).toBe(true);
    await store.onApplicationShutdown();
    await store.withDatabase(PROJECT, (db) =>
      expect(db.prepare('PRAGMA user_version').get()!.user_version).toBe(2),
    );
  });
  it('preserves legacy version 1 tables and rows and never copies Postgres data', async () => {
    mkdirSync(store.projectDir(PROJECT));
    const db = new DatabaseSync(store.file(PROJECT));
    db.exec(
      "CREATE TABLE users (id TEXT, password_hash TEXT); INSERT INTO users VALUES ('legacy', 'hash'); PRAGMA user_version=1;",
    );
    db.close();
    await store.withDatabase(PROJECT, (current) => {
      expect(current.prepare('SELECT * FROM users').get()).toEqual({
        id: 'legacy',
        password_hash: 'hash',
      });
      expect(current.prepare('PRAGMA user_version').get()!.user_version).toBe(
        2,
      );
      expect(
        current
          .prepare("SELECT name FROM sqlite_master WHERE type='table'")
          .all(),
      ).toEqual([{ name: 'users' }]);
    });
  });
  it('rejects future database versions without overwriting them', async () => {
    mkdirSync(store.projectDir(PROJECT));
    const db = new DatabaseSync(store.file(PROJECT));
    db.exec('PRAGMA user_version=99');
    db.close();
    await expect(
      store.withDatabase(PROJECT, () => undefined),
    ).rejects.toThrow();
    const existing = new DatabaseSync(store.file(PROJECT), { readOnly: true });
    expect(existing.prepare('PRAGMA user_version').get()!.user_version).toBe(
      99,
    );
    existing.close();
  });
  it('removes the whole project folder on delete and rejects reopening it', async () => {
    await store.withDatabase(PROJECT, () => undefined);
    await store.drop(PROJECT);
    expect(existsSync(store.projectDir(PROJECT))).toBe(false);
    await expect(store.withDatabase(PROJECT, () => undefined)).rejects.toThrow(
      'deleted',
    );
    expect(() => store.projectDir('../escape')).toThrow('Invalid project id');
  });
});
