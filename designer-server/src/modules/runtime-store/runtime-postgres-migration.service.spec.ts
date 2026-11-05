import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { PrismaService } from '../../database/prisma.service';
import { RuntimeAccountsStore } from './runtime-accounts.store';
import { RuntimePostgresMigrationService } from './runtime-postgres-migration.service';
import { RuntimeStoreService } from './runtime-store.service';
import { runtimeSchemaName } from './runtime-schema';

const PROJECT = '10000000-0000-4000-8000-000000000001';
const OTHER = '10000000-0000-4000-8000-000000000002';
const USER = '20000000-0000-4000-8000-000000000001';
const ROLE = '30000000-0000-4000-8000-000000000001';
const now = new Date('2026-11-04T08:00:00.000Z');
const legacy = {
  users: [
    {
      id: USER,
      employee_code: 'E1',
      password_hash: 'legacy-hash',
      department: 'IT',
      workshop: null,
      role_id: ROLE,
      status: 'ACTIVE',
      token_version: 2,
      created_at: now,
      updated_at: now,
    },
  ],
  refresh_tokens: [
    {
      id: ROLE,
      user_id: USER,
      family_id: ROLE,
      token_hash: 'refresh-hash',
      expires_at: now,
      used_at: null,
      created_at: now,
    },
  ],
  auth_events: [
    {
      id: USER,
      user_id: USER,
      employee_code: 'E1',
      action: 'login',
      ip_address: null,
      detail: { migrated: true },
      created_at: now,
    },
  ],
};

describe('Postgres runtime import into SQLite', () => {
  let root: string;
  let storage: RuntimeStoreService;
  let accounts: RuntimeAccountsStore;
  let sourcePresent: boolean;
  let archived: boolean;
  let failRename: boolean;
  let failCopy: boolean;
  let migration: RuntimePostgresMigrationService;
  let raw: jest.Mock;
  let execute: jest.Mock;
  let projects: jest.Mock;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'runtime-import-'));
    storage = new RuntimeStoreService(
      new ConfigService({ RUNTIME_DATA_DIR: root }),
    );
    accounts = new RuntimeAccountsStore(storage);
    sourcePresent = true;
    archived = false;
    failRename = false;
    failCopy = false;
    raw = jest.fn(async (sql: string) => {
      if (sql.includes('information_schema.schemata'))
        return [
          ...(sourcePresent
            ? [{ schema_name: runtimeSchemaName(PROJECT) }]
            : []),
          ...(archived
            ? [{ schema_name: runtimeSchemaName(PROJECT) + '_migrated' }]
            : []),
        ];
      if (sql.includes('max("version")')) return [{ version: 1 }];
      const table = Object.keys(legacy).find((table) =>
        sql.endsWith(`."${table}"`),
      ) as keyof typeof legacy;
      if (failCopy && table === 'users')
        return [{ ...legacy.users[0], status: 'INVALID' }];
      return structuredClone(legacy[table] ?? []);
    });
    execute = jest.fn(async (sql: string) => {
      if (sql.startsWith('ALTER SCHEMA')) {
        if (failRename) throw new Error('rename failed');
        sourcePresent = false;
        archived = true;
      }
      return 0;
    });
    const tx = { $queryRawUnsafe: raw, $executeRawUnsafe: execute };
    projects = jest.fn(async () => [{ id: PROJECT }]);
    const prisma = {
      project: { findMany: projects },
      $transaction: jest.fn(async (fn) => fn(tx)),
    } as unknown as PrismaService;
    migration = new RuntimePostgresMigrationService(prisma, storage);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });
  afterEach(async () => {
    await storage.onApplicationShutdown();
    rmSync(root, { recursive: true, force: true });
    jest.restoreAllMocks();
  });

  it('copies all tables with IDs/hashes/dates/JSON intact and only then archives the source schema', async () => {
    await migration.onApplicationBootstrap();
    expect(await accounts.findByCode(PROJECT, 'E1')).toMatchObject({
      id: USER,
      passwordHash: 'legacy-hash',
      tokenVersion: 2,
      createdAt: now,
    });
    expect(
      await accounts.findRefreshToken(PROJECT, 'refresh-hash'),
    ).toMatchObject({ id: ROLE, userId: USER, usedAt: null, expiresAt: now });
    expect((await accounts.listEvents(PROJECT, USER, 10))[0].detail).toEqual({
      migrated: true,
    });
    expect(execute).toHaveBeenCalledWith(
      `ALTER SCHEMA "${runtimeSchemaName(PROJECT)}" RENAME TO "${runtimeSchemaName(PROJECT)}_migrated"`,
    );
    expect(
      execute.mock.calls.some(([sql]) => String(sql).includes('DROP SCHEMA')),
    ).toBe(false);
    expect(
      existsSync(
        join(storage.projectDir(PROJECT), '.postgres-migration.pending'),
      ),
    ).toBe(false);
    const count = raw.mock.calls.length;
    await migration.migrateProject(PROJECT);
    expect(raw).toHaveBeenCalledTimes(count);
  });

  it('does not create files for a project without a legacy schema', async () => {
    sourcePresent = false;
    await migration.migrateProject(PROJECT);
    expect(existsSync(storage.projectDir(PROJECT))).toBe(false);
  });

  it('does not publish a partial database or rename the source when SQLite copy fails', async () => {
    failCopy = true;
    await expect(migration.migrateProject(PROJECT)).rejects.toThrow();
    expect(storage.exists(PROJECT)).toBe(false);
    expect(sourcePresent).toBe(true);
    expect(readdirSync(storage.projectDir(PROJECT))).toEqual([]);
  });

  it('resumes a failed schema rename without recopying or overwriting new SQLite changes', async () => {
    failRename = true;
    await expect(migration.migrateProject(PROJECT)).rejects.toThrow(
      'rename failed',
    );
    expect(storage.exists(PROJECT)).toBe(true);
    expect(
      existsSync(
        join(storage.projectDir(PROJECT), '.postgres-migration.pending'),
      ),
    ).toBe(true);
    await accounts.updateUser(PROJECT, USER, { department: 'New department' });
    failRename = false;
    raw.mockClear();
    await migration.migrateProject(PROJECT);
    expect((await accounts.findById(PROJECT, USER))!.department).toBe(
      'New department',
    );
    expect(
      raw.mock.calls.some(([sql]) => String(sql).includes('FROM "proj_')),
    ).toBe(false);
    expect(archived).toBe(true);
  });

  it('recovers from an archived source if the target file is missing', async () => {
    sourcePresent = false;
    archived = true;
    await migration.migrateProject(PROJECT);
    expect(await accounts.findById(PROJECT, USER)).toBeDefined();
    expect(
      execute.mock.calls.some(([sql]) =>
        String(sql).startsWith('ALTER SCHEMA'),
      ),
    ).toBe(false);
  });

  it('isolates migration failures so later projects still run', async () => {
    projects.mockResolvedValue([{ id: PROJECT }, { id: OTHER }]);
    const run = jest
      .spyOn(migration, 'migrateProject')
      .mockRejectedValueOnce(new Error('first'))
      .mockResolvedValueOnce();
    await migration.onApplicationBootstrap();
    expect(run).toHaveBeenNthCalledWith(2, OTHER);
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      expect.stringContaining(PROJECT),
    );
  });
});
