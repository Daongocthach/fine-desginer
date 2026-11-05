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
import { RuntimeAccountsStore } from '../runtime-store/runtime-accounts.store';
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
  let accounts: RuntimeAccountsStore;
  let service: RuntimeDataService;
  let log: jest.Mock;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'runtime-data-'));
    storage = new RuntimeStoreService(
      new ConfigService({ RUNTIME_DATA_DIR: root }),
    );
    accounts = new RuntimeAccountsStore(storage);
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
    accounts.createUser(PROJECT, {
      employeeCode: code,
      passwordHash: 'secret-password-hash',
      roleId: PROJECT,
      department: null,
      workshop: null,
      status: 'ACTIVE',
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
      schemaVersion: 1,
      backups: [],
      tables: [
        { name: 'users', rowCount: 1 },
        { name: 'refresh_tokens', rowCount: 0 },
        { name: 'auth_events', rowCount: 0 },
      ],
    });
    expect(result.sizeBytes).toBeGreaterThan(0);
    expect(result.walSizeBytes).toBeGreaterThanOrEqual(0);
    expect(Number.isNaN(Date.parse(result.createdAt!))).toBe(false);
    expect(JSON.stringify(result)).not.toContain(root);
  });

  it('browses only whitelisted columns, ordered newest first and paginated', async () => {
    const old = await create('OLD'),
      next = await create('NEW');
    await accounts.insertRefreshToken(PROJECT, {
      userId: old.id,
      familyId: PROJECT,
      tokenHash: 'secret-token-hash',
      expiresAt: new Date(),
    });
    await accounts.logEvent(PROJECT, {
      userId: old.id,
      action: 'login',
      detail: { safe: true },
    });
    await storage.withDatabase(PROJECT, (db) => {
      db.prepare('UPDATE users SET created_at = ? WHERE id = ?').run(
        '2020-01-01T00:00:00.000Z',
        old.id,
      );
      db.prepare('UPDATE users SET created_at = ? WHERE id = ?').run(
        '2026-01-01T00:00:00.000Z',
        next.id,
      );
    });
    const page = await service.rows(PROJECT, 'users', { offset: 0, limit: 1 });
    expect(page.total).toBe(2);
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0][page.columns.indexOf('employee_code')]).toBe('NEW');
    expect(page.columns).not.toContain('password_hash');
    expect(page.columns).not.toContain('token_hash');
    expect(JSON.stringify(page)).not.toContain('secret-');
    const second = await service.rows(PROJECT, 'users', {
      offset: 1,
      limit: 1,
    });
    expect(second.rows[0][second.columns.indexOf('employee_code')]).toBe('OLD');
    const events = await service.rows(PROJECT, 'auth_events', {
      offset: 0,
      limit: 50,
    });
    expect(events.total).toBe(1);
    expect(events.rows[0][events.columns.indexOf('detail')]).toBe(
      '{"safe":true}',
    );
  });

  it('rejects SQL injection, forbidden token browsing and invalid pagination before creating a database', async () => {
    for (const table of [
      'refresh_tokens',
      'users; DROP TABLE users',
      '__proto__',
      'constructor',
    ])
      await expect(
        service.rows(OTHER, table, { offset: 0, limit: 50 }),
      ).rejects.toBeInstanceOf(BadRequestException);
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
