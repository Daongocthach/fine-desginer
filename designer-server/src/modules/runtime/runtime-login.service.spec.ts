import { DatabaseSync } from 'node:sqlite';
import type { AuthUser } from '../../common/interfaces/auth-user.interface';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RuntimeStoreService } from '../runtime-store/runtime-store.service';
import { RuntimeLoginService } from './runtime-login.service';
import { hashRuntimePassword } from './runtime-password.utils';
import { RuntimePublicationService } from './runtime-publication.service';

describe('RuntimeLoginService', () => {
  let service: RuntimeLoginService;
  let store: {
    exists: jest.Mock;
    acquire: jest.Mock;
    connection: jest.Mock;
  };
  let publication: {
    assertPublished: jest.Mock;
  };
  let prisma: {
    project: { findUnique: jest.Mock };
  };
  let audit: {
    log: jest.Mock;
  };
  let db: InstanceType<typeof DatabaseSync>;

  const projectId = 'f4dc8e24-bb33-4301-9db8-94c955973410';
  const testUser: AuthUser = {
    id: '11111111-1111-1111-1111-111111111111',
    sessionId: 'session-123',
    username: 'designer-admin',
    role: 'ADMIN' as never,
  };

  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    store = {
      exists: jest.fn().mockReturnValue(true),
      acquire: jest.fn().mockResolvedValue(() => undefined),
      connection: jest.fn().mockReturnValue(db),
    };
    publication = {
      assertPublished: jest.fn().mockResolvedValue(undefined),
    };
    prisma = {
      project: { findUnique: jest.fn().mockResolvedValue({ id: projectId }) },
    };
    audit = {
      log: jest.fn(),
    };

    service = new RuntimeLoginService(
      store as unknown as RuntimeStoreService,
      publication as unknown as RuntimePublicationService,
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
    );
  });

  afterEach(() => {
    db.close();
  });

  function setupUsersTable() {
    db.exec(`
      CREATE TABLE users (
        username      TEXT PRIMARY KEY,
        password_hash TEXT NOT NULL,
        display_name  TEXT,
        role          TEXT,
        active        INTEGER NOT NULL DEFAULT 1
      );
    `);
  }

  it('succeeds with correct password and trims username', async () => {
    setupUsersTable();
    const hash = await hashRuntimePassword('admin123');
    db.prepare(
      'INSERT INTO users (username, password_hash, display_name, role, active) VALUES (?, ?, ?, ?, ?)',
    ).run('admin', hash, 'Admin User', 'SUPER_ADMIN', 1);

    const result = await service.login(
      projectId,
      { username: '  admin  ', password: 'admin123' },
      '127.0.0.1',
    );

    expect(result).toEqual({
      ok: true,
      user: {
        username: 'admin',
        displayName: 'Admin User',
        role: 'SUPER_ADMIN',
      },
    });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RUNTIME_LOGIN',
        projectId,
        actor: 'admin',
        detail: { username: 'admin', success: true },
      }),
    );
  });

  it('fails with wrong password', async () => {
    setupUsersTable();
    const hash = await hashRuntimePassword('admin123');
    db.prepare(
      'INSERT INTO users (username, password_hash, display_name, role, active) VALUES (?, ?, ?, ?, ?)',
    ).run('admin', hash, 'Admin User', 'SUPER_ADMIN', 1);

    const result = await service.login(
      projectId,
      { username: 'admin', password: 'wrong-password' },
      '127.0.0.1',
    );

    expect(result).toEqual({ ok: false });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RUNTIME_LOGIN',
        projectId,
        actor: 'admin',
        detail: { username: 'admin', success: false },
      }),
    );
  });

  it('fails when user does not exist (runs dummy hash)', async () => {
    setupUsersTable();
    const result = await service.login(
      projectId,
      { username: 'nonexistent', password: 'password' },
      '127.0.0.1',
    );

    expect(result).toEqual({ ok: false });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RUNTIME_LOGIN',
        projectId,
        actor: 'nonexistent',
        detail: { username: 'nonexistent', success: false },
      }),
    );
  });

  it('fails when user is inactive (active = 0)', async () => {
    setupUsersTable();
    const hash = await hashRuntimePassword('admin123');
    db.prepare(
      'INSERT INTO users (username, password_hash, display_name, role, active) VALUES (?, ?, ?, ?, ?)',
    ).run('blocked_user', hash, 'Blocked User', 'OPERATOR', 0);

    const result = await service.login(
      projectId,
      { username: 'blocked_user', password: 'admin123' },
      '127.0.0.1',
    );

    expect(result).toEqual({ ok: false });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RUNTIME_LOGIN',
        projectId,
        actor: 'blocked_user',
        detail: { username: 'blocked_user', success: false },
      }),
    );
  });

  it('fails when users table does not exist', async () => {
    // No table created
    const result = await service.login(
      projectId,
      { username: 'admin', password: 'password' },
      '127.0.0.1',
    );

    expect(result).toEqual({ ok: false });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RUNTIME_LOGIN',
        projectId,
        actor: 'admin',
        detail: { username: 'admin', success: false },
      }),
    );
  });

  it('fails when runtime.db does not exist and does not create database', async () => {
    store.exists.mockReturnValue(false);

    const result = await service.login(
      projectId,
      { username: 'admin', password: 'password' },
      '127.0.0.1',
    );

    expect(result).toEqual({ ok: false });
    expect(store.connection).not.toHaveBeenCalled();
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RUNTIME_LOGIN',
        projectId,
        actor: 'admin',
        detail: { username: 'admin', success: false },
      }),
    );
  });

  it('fails when password_hash column has malformed hash format', async () => {
    setupUsersTable();
    db.prepare(
      'INSERT INTO users (username, password_hash, display_name, role, active) VALUES (?, ?, ?, ?, ?)',
    ).run('admin', 'plain-text-invalid-hash', 'Admin', 'OPERATOR', 1);

    const result = await service.login(
      projectId,
      { username: 'admin', password: 'plain-text-invalid-hash' },
      '127.0.0.1',
    );

    expect(result).toEqual({ ok: false });
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'RUNTIME_LOGIN',
        projectId,
        actor: 'admin',
        detail: { username: 'admin', success: false },
      }),
    );
  });

  it('fails when users table is missing required columns', async () => {
    db.exec('CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT);');
    const result = await service.login(
      projectId,
      { username: 'admin', password: 'password' },
      '127.0.0.1',
    );

    expect(result).toEqual({ ok: false });
  });

  it('verifies that preview login succeeds without requiring active publication', async () => {
    setupUsersTable();
    const hash = await hashRuntimePassword('preview123');
    db.prepare(
      'INSERT INTO users (username, password_hash, display_name, role, active) VALUES (?, ?, ?, ?, ?)',
    ).run('operator', hash, 'Plant Operator', 'OPERATOR', 1);

    const result = await service.previewLogin(
      projectId,
      { username: 'operator', password: 'preview123' },
      testUser,
      '127.0.0.1',
    );

    expect(publication.assertPublished).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: true,
      user: {
        username: 'operator',
        displayName: 'Plant Operator',
        role: 'OPERATOR',
      },
    });
  });
});
