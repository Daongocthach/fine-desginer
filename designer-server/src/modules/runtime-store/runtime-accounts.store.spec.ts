import { Logger } from '@nestjs/common';
import * as files from 'node:fs/promises';
import { ConfigService } from '@nestjs/config';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RuntimeAccountsStore } from './runtime-accounts.store';
import { RuntimeStoreService } from './runtime-store.service';
import { migrateSqlite, sqliteTransaction } from './runtime-sqlite.schema';

const PROJECT = '10000000-0000-4000-8000-000000000001';
const OTHER = '10000000-0000-4000-8000-000000000002';
const ROLE = '20000000-0000-4000-8000-000000000001';

describe('SQLite runtime accounts', () => {
  let root: string;
  let storage: RuntimeStoreService;
  let store: RuntimeAccountsStore;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'runtime-store-'));
    storage = new RuntimeStoreService(
      new ConfigService({ RUNTIME_DATA_DIR: root }),
    );
    store = new RuntimeAccountsStore(storage);
  });
  afterEach(async () => {
    await storage.onApplicationShutdown();
    rmSync(root, { recursive: true, force: true });
  });
  const create = (
    employeeCode = 'E001',
    status: 'PENDING' | 'ACTIVE' | 'LOCKED' = 'ACTIVE',
  ) =>
    store.createUser(PROJECT, {
      employeeCode,
      passwordHash: 'hash',
      roleId: ROLE,
      department: 'Engineering',
      workshop: 'W9',
      status,
    });

  it('lazily migrates an empty database once with WAL and required pragmas', async () => {
    expect(storage.exists(PROJECT)).toBe(false);
    await storage.withDatabase(PROJECT, (db) => {
      expect(db.prepare('PRAGMA user_version').get()!.user_version).toBe(1);
      expect(db.prepare('PRAGMA journal_mode').get()!.journal_mode).toBe('wal');
      expect(db.prepare('PRAGMA synchronous').get()!.synchronous).toBe(1);
      expect(db.prepare('PRAGMA foreign_keys').get()!.foreign_keys).toBe(1);
      expect(db.prepare('PRAGMA busy_timeout').get()!.timeout).toBe(5000);
      migrateSqlite(db);
      expect(
        db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all(),
      ).toHaveLength(3);
    });
    expect(storage.exists(PROJECT)).toBe(true);
    expect(() => storage.file('../escape')).toThrow('Invalid project id');
  });

  it('keeps CRUD fields, dates, unique employee codes, role counts and organization parity', async () => {
    const user = await create();
    const pending = await create('ZZZ', 'PENDING');
    expect(user.createdAt).toBeInstanceOf(Date);
    expect(user).not.toHaveProperty('passwordHash');
    expect((await store.findByCode(PROJECT, 'E001'))!.passwordHash).toBe(
      'hash',
    );
    expect((await store.listUsers(PROJECT)).map((u) => u.id)).toEqual([
      pending.id,
      user.id,
    ]);
    await expect(create()).rejects.toThrow(
      'This employee code already has an account',
    );
    expect(await store.countByRole(PROJECT)).toEqual(new Map([[ROLE, 2]]));
    expect(await store.organization(PROJECT)).toEqual({
      departments: ['Engineering'],
      workshops: ['W9'],
    });
    expect(
      await store.updateUser(PROJECT, user.id, {
        department: null,
        workshop: 'W8',
      }),
    ).toMatchObject({ department: null, workshop: 'W8' });
    expect(await store.findById(PROJECT, 'missing')).toBeUndefined();
    expect(await store.updateUser(PROJECT, 'missing', {})).toBeUndefined();
    expect(await store.deleteUser(PROJECT, user.id)).toBe(true);
    expect(await store.deleteUser(PROJECT, user.id)).toBe(false);
    expect(await store.findByCode(OTHER, 'E001')).toBeUndefined();
  });

  it('revokes refresh tokens on account update and cascades deletion without losing event history', async () => {
    const user = await create();
    await store.insertRefreshToken(PROJECT, {
      userId: user.id,
      familyId: ROLE,
      tokenHash: 'token',
      expiresAt: new Date(Date.now() + 60000),
    });
    await store.logEvent(PROJECT, {
      userId: user.id,
      employeeCode: user.employeeCode,
      action: 'login',
      detail: { source: 'runtime' },
    });
    expect(
      await store.updateUser(PROJECT, user.id, {
        revokeTokens: true,
        passwordHash: 'new-hash',
        status: 'LOCKED',
      }),
    ).toMatchObject({ tokenVersion: 1, status: 'LOCKED' });
    expect(await store.findRefreshToken(PROJECT, 'token')).toBeUndefined();
    expect(
      (await store.findByCode(PROJECT, user.employeeCode))!.passwordHash,
    ).toBe('new-hash');
    await store.insertRefreshToken(PROJECT, {
      userId: user.id,
      familyId: ROLE,
      tokenHash: 'again',
      expiresAt: new Date(Date.now() + 60000),
    });
    await store.deleteUser(PROJECT, user.id);
    expect(await store.findRefreshToken(PROJECT, 'again')).toBeUndefined();
    await storage.withDatabase(PROJECT, (db) =>
      expect(
        db.prepare('SELECT user_id FROM auth_events').get()!.user_id,
      ).toBeNull(),
    );
  });

  it('rotates tokens once under concurrent requests and rolls back a failed rotation', async () => {
    const user = await create();
    const token = {
      userId: user.id,
      familyId: ROLE,
      tokenHash: 'old',
      expiresAt: new Date(Date.now() + 60000),
    };
    await store.insertRefreshToken(PROJECT, token);
    const old = (await store.findRefreshToken(PROJECT, 'old'))!;
    await expect(
      store.transaction(async (tx) => {
        await store.consumeRefreshToken(PROJECT, old.id, tx);
        throw new Error('abort');
      }),
    ).rejects.toThrow('abort');
    expect((await store.findRefreshToken(PROJECT, 'old'))!.usedAt).toBeNull();
    const rotate = () =>
      store.transaction(async (tx) => {
        if (!(await store.consumeRefreshToken(PROJECT, old.id, tx)))
          return false;
        await store.insertRefreshToken(
          PROJECT,
          { ...token, tokenHash: 'new' },
          tx,
        );
        return true;
      });
    expect((await Promise.all([rotate(), rotate()])).sort()).toEqual([
      false,
      true,
    ]);
    expect(
      (await store.findRefreshToken(PROJECT, 'old'))!.usedAt,
    ).toBeInstanceOf(Date);
    expect((await store.findRefreshToken(PROJECT, 'new'))!.expiresAt).toEqual(
      token.expiresAt,
    );
    await store.deleteTokenFamily(PROJECT, ROLE);
    expect(await store.findRefreshToken(PROJECT, 'new')).toBeUndefined();
  });

  it('prunes expired and old consumed tokens, counts failures and parses JSON events', async () => {
    const user = await create();
    for (const [tokenHash, expiresAt] of [
      ['expired', new Date(0)],
      ['old-used', new Date(Date.now() + 60000)],
      ['live', new Date(Date.now() + 60000)],
    ] as const)
      await store.insertRefreshToken(PROJECT, {
        userId: user.id,
        familyId: ROLE,
        tokenHash,
        expiresAt,
      });
    await storage.withDatabase(PROJECT, (db) =>
      db
        .prepare('UPDATE refresh_tokens SET used_at = ? WHERE token_hash = ?')
        .run(new Date(0).toISOString(), 'old-used'),
    );
    await store.pruneTokens(PROJECT, user.id);
    expect(await store.findRefreshToken(PROJECT, 'expired')).toBeUndefined();
    expect(await store.findRefreshToken(PROJECT, 'old-used')).toBeUndefined();
    expect(await store.findRefreshToken(PROJECT, 'live')).toBeDefined();
    await store.logEvent(PROJECT, {
      userId: user.id,
      employeeCode: user.employeeCode,
      action: 'login_failed',
      detail: { reason: 'invalid' },
      ipAddress: 'a'.repeat(101),
    });
    expect(
      await store.countFailures(PROJECT, user.employeeCode, new Date(0)),
    ).toBe(1);
    expect(await store.countFailures(PROJECT, 'other', new Date(0))).toBe(0);
    expect(
      await store.countFailures(
        PROJECT,
        user.employeeCode,
        new Date(Date.now() + 60000),
      ),
    ).toBe(0);
    const [event] = await store.listEvents(PROJECT, user.id, 10);
    expect(event.detail).toEqual({ reason: 'invalid' });
    expect(event.createdAt).toBeInstanceOf(Date);
    expect(event.ipAddress).toHaveLength(100);
  });

  it('enforces SQLite constraints and rolls back a multi-write transaction', async () => {
    const user = await create();
    await storage.withDatabase(PROJECT, (db) => {
      expect(() =>
        db
          .prepare("UPDATE users SET status = 'INVALID' WHERE id = ?")
          .run(user.id),
      ).toThrow();
      expect(() =>
        sqliteTransaction(db, () => {
          db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
          throw new Error('rollback');
        }),
      ).toThrow('rollback');
    });
    expect(await store.findById(PROJECT, user.id)).toBeDefined();
    await expect(
      store.insertRefreshToken(PROJECT, {
        userId: 'missing',
        familyId: ROLE,
        tokenHash: 'x',
        expiresAt: new Date(),
      }),
    ).rejects.toThrow();
  });

  it('closes a connection and removes the project directory including backups', async () => {
    await create();
    let connection!: ReturnType<RuntimeStoreService['connection']>;
    await storage.withDatabase(PROJECT, (db) => {
      connection = db;
    });
    await storage.drop(PROJECT);
    expect(existsSync(storage.projectDir(PROJECT))).toBe(false);
    expect(() => connection.prepare('SELECT 1')).toThrow();
    await storage.drop(PROJECT);
    await expect(store.listUsers(PROJECT)).rejects.toThrow('deleted');
    expect(existsSync(storage.projectDir(PROJECT))).toBe(false);
  });

  it('logs filesystem cleanup failures without failing project deletion', async () => {
    await create();
    const remove = jest
      .spyOn(files, 'rm')
      .mockRejectedValue(new Error('permission denied'));
    const log = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    try {
      await expect(storage.drop(PROJECT)).resolves.toBeUndefined();
      expect(log).toHaveBeenCalledWith(expect.stringContaining(PROJECT));
    } finally {
      remove.mockRestore();
      log.mockRestore();
    }
  });
});
