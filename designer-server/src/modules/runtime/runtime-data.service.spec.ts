import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import type { AuditService } from '../audit/audit.service';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import { RuntimeDataQueryDto } from './dto/runtime-data.dto';
import { RuntimeDataService } from './runtime-data.service';

const PROJECT = '10000000-0000-4000-8000-000000000001';
const OTHER = '10000000-0000-4000-8000-000000000002';
const USER: AuthUser = {
  id: PROJECT,
  username: 'designer',
  role: 'ADMIN',
  sessionId: PROJECT,
};

describe('runtime data administration', () => {
  let root: string;
  let storage: RuntimeStoreService;
  let service: RuntimeDataService;
  let log: jest.Mock;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'runtime-data-'));
    storage = new RuntimeStoreService(
      new ConfigService({ RUNTIME_DATA_DIR: root }),
    );
    log = jest.fn();
    service = new RuntimeDataService(storage, {
      log,
    } as unknown as AuditService);
  });
  afterEach(async () => {
    jest.useRealTimers();
    await storage.onApplicationShutdown();
    rmSync(root, { recursive: true, force: true });
  });
  const create = (code = 'E001') =>
    storage.withDatabase(PROJECT, (db) => {
      db.exec(
        'CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, employee_code TEXT, password_hash TEXT, created_at TEXT)',
      );
      db.prepare(
        'INSERT INTO users (employee_code, password_hash, created_at) VALUES (?, ?, ?)',
      ).run(code, 'legacy-hash', new Date().toISOString());
    });

  it('returns the exact empty info shape without creating a directory or database', async () => {
    expect(await service.info(PROJECT)).toEqual({
      exists: false,
      fileName: 'runtime.db',
      sizeBytes: 0,
      walSizeBytes: 0,
      schemaVersion: 0,
      createdAt: null,
      tables: [],
      backups: [],
    });
    expect(existsSync(storage.projectDir(PROJECT))).toBe(false);
  });

  it('reports all table counts and file sizes without exposing filesystem paths', async () => {
    await create();
    const result = await service.info(PROJECT);
    expect(result).toMatchObject({
      exists: true,
      fileName: 'runtime.db',
      schemaVersion: 2,
      backups: [],
      tables: [{ name: 'users', rowCount: 1 }],
    });
    expect(result.sizeBytes).toBeGreaterThan(0);
    expect(result.walSizeBytes).toBeGreaterThanOrEqual(0);
    expect(Number.isNaN(Date.parse(result.createdAt!))).toBe(false);
    expect(JSON.stringify(result)).not.toContain(root);
  });

  it('starts with no tables and browses any existing table without secret columns', async () => {
    await storage.withDatabase(PROJECT, () => undefined);
    expect((await service.info(PROJECT)).tables).toEqual([]);
    await create('FIRST');
    await create('SECOND');
    const page = await service.rows(PROJECT, 'users', { offset: 1, limit: 1 });
    expect(page.columns).toEqual(['id', 'employee_code', 'created_at']);
    expect(page.total).toBe(2);
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0][1]).toBe('FIRST');
    expect(JSON.stringify(page.rows)).not.toContain('legacy-hash');
    await storage.withDatabase(PROJECT, (db) =>
      db.exec(
        `CREATE TABLE "a"" quoted" ("value" TEXT); INSERT INTO "a"" quoted" VALUES ('ok'); CREATE TABLE z (id INTEGER PRIMARY KEY AUTOINCREMENT);`,
      ),
    );
    expect((await service.info(PROJECT)).tables.map((t) => t.name)).toEqual([
      'a" quoted',
      'users',
      'z',
    ]);
    expect(
      await service.rows(PROJECT, 'a" quoted', { offset: 0, limit: 50 }),
    ).toMatchObject({
      columns: ['value'],
      rows: [['ok']],
      total: 1,
      rowIds: [1],
      editable: true,
    });
  });

  it('rejects unknown/internal tables and SQL injection with 404, validates pagination, and does not create absent DBs', async () => {
    await create();
    for (const table of [
      'sqlite_master',
      'users; DROP TABLE users',
      '__proto__',
      'constructor',
      'unknown',
    ])
      await expect(
        service.rows(PROJECT, table, { offset: 0, limit: 50 }),
      ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.rows(OTHER, 'users', { offset: 0, limit: 50 }),
    ).rejects.toBeInstanceOf(NotFoundException);
    for (const query of [
      { offset: -1, limit: 50 },
      { offset: 0, limit: 201 },
      { offset: 0, limit: 0 },
    ])
      await expect(service.rows(OTHER, 'users', query)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    expect(storage.exists(OTHER)).toBe(false);
  });

  it('creates a consistent VACUUM INTO backup, downloads it and audits all backup actions', async () => {
    await create();
    const backup = await service.createBackup(PROJECT, USER);
    expect(backup.fileName).toMatch(/^runtime-\d{8}-\d{6}\.db$/);
    expect(backup.sizeBytes).toBeGreaterThan(0);
    const snapshot = new DatabaseSync(
      join(storage.projectDir(PROJECT), 'backups', backup.fileName),
      { readOnly: true },
    );
    try {
      expect(
        snapshot.prepare('PRAGMA integrity_check').get()!.integrity_check,
      ).toBe('ok');
      expect(
        snapshot.prepare('SELECT employee_code FROM users').get()!
          .employee_code,
      ).toBe('E001');
    } finally {
      snapshot.close();
    }
    await create('AFTER_BACKUP');
    const bytes = await service.download(PROJECT, backup.fileName, USER);
    expect(bytes.subarray(0, 16).toString()).toBe('SQLite format 3\0');
    await service.deleteBackup(PROJECT, backup.fileName, USER);
    expect((await service.info(PROJECT)).backups).toEqual([]);
    expect(log.mock.calls.map(([event]) => event.action)).toEqual([
      'runtime_data.backup.create',
      'runtime_data.backup.download',
      'runtime_data.backup.delete',
    ]);
    expect(log).toHaveBeenLastCalledWith(
      expect.objectContaining({
        projectId: PROJECT,
        userId: USER.id,
        target: backup.fileName,
      }),
    );
  });

  it('lazily creates a database on backup and retains only the ten newest backups', async () => {
    jest.useFakeTimers();
    let latest = '';
    for (let i = 0; i < 12; i++) {
      jest.setSystemTime(new Date(Date.UTC(2026, 10, 4, 12, 0, i)));
      latest = (await service.createBackup(PROJECT, USER)).fileName;
    }
    const backups = (await service.info(PROJECT)).backups;
    expect(backups).toHaveLength(10);
    expect(backups[0].fileName).toBe(latest);
    expect(backups.at(-1)!.fileName).toBe('runtime-20261104-120002.db');
    await expect(service.createBackup(PROJECT, USER)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect((await service.info(PROJECT)).backups).toHaveLength(10);
  });

  it('deletes the database but keeps backups, and starts empty next time', async () => {
    await create();
    const backup = await service.createBackup(PROJECT, USER);
    await service.deleteDatabase(PROJECT, USER);
    expect(storage.exists(PROJECT)).toBe(false);
    const info = await service.info(PROJECT);
    expect(info.exists).toBe(false);
    expect(info.backups.map((item) => item.fileName)).toEqual([
      backup.fileName,
    ]);
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'runtime_data.database.delete' }),
    );
    await storage.withDatabase(PROJECT, () => undefined);
    expect((await service.info(PROJECT)).tables).toEqual([]);
    await expect(service.deleteDatabase(OTHER, USER)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('validates backup paths and isolates projects', async () => {
    const backup = await service.createBackup(PROJECT, USER);
    for (const name of [
      '../runtime.db',
      'runtime.db',
      'runtime-20261104-120000.db/../x',
      '/etc/passwd',
    ]) {
      await expect(
        service.download(PROJECT, name, USER),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.deleteBackup(PROJECT, name, USER),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    await expect(
      service.download(OTHER, backup.fileName, USER),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.exists(OTHER)).toBe(false);
    await service.deleteBackup(PROJECT, backup.fileName, USER);
    await expect(
      service.download(PROJECT, backup.fileName, USER),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('validates transformed pagination DTO values and defaults', async () => {
    const query = plainToInstance(RuntimeDataQueryDto, {
      offset: '10',
      limit: '200',
    });
    expect(await validate(query)).toHaveLength(0);
    expect(query).toEqual({ offset: 10, limit: 200 });
    expect(
      await validate(plainToInstance(RuntimeDataQueryDto, { limit: '201' })),
    ).not.toHaveLength(0);
    expect(
      await validate(plainToInstance(RuntimeDataQueryDto, { offset: '1.2' })),
    ).not.toHaveLength(0);
    expect(new RuntimeDataQueryDto()).toEqual({ offset: 0, limit: 50 });
  });
});
