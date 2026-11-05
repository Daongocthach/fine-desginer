import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { RuntimeStoreService } from './runtime-store.service';
import { RuntimeSqliteTransaction } from './runtime-sqlite.transaction';
import { sqliteTransaction } from './runtime-sqlite.schema';

export const RUNTIME_ACCOUNT_STATUSES = [
  'PENDING',
  'ACTIVE',
  'LOCKED',
] as const;
export type RuntimeAccountStatus = (typeof RUNTIME_ACCOUNT_STATUSES)[number];

/** A runtime account, without its password hash. */
export interface RuntimeAccount {
  id: string;
  employeeCode: string;
  department: string | null;
  workshop: string | null;
  roleId: string;
  status: RuntimeAccountStatus;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface RuntimeAccountWithHash extends RuntimeAccount {
  passwordHash: string;
}

export interface RuntimeRefreshTokenRow {
  id: string;
  userId: string;
  familyId: string;
  expiresAt: Date;
  usedAt: Date | null;
}

export interface RuntimeAuthEvent {
  id: string;
  userId: string | null;
  employeeCode: string | null;
  action: string;
  ipAddress: string | null;
  detail: Prisma.JsonValue;
  createdAt: Date;
}

export interface NewRuntimeAccount {
  employeeCode: string;
  passwordHash: string;
  department: string | null;
  workshop: string | null;
  roleId: string;
  status: RuntimeAccountStatus;
}

export interface RuntimeAccountPatch {
  department?: string | null;
  workshop?: string | null;
  roleId?: string;
  status?: RuntimeAccountStatus;
  passwordHash?: string;
  /** Invalidates every access token of the account (lock, new password). */
  revokeTokens?: boolean;
}

const ACCOUNT_COLUMNS = `id, employee_code AS employeeCode, department, workshop,
  role_id AS roleId, status, token_version AS tokenVersion,
  created_at AS createdAt, updated_at AS updatedAt`;

type AccountRow = Omit<RuntimeAccount, 'createdAt' | 'updatedAt'> & {
  createdAt: string;
  updatedAt: string;
};
const account = (row: AccountRow): RuntimeAccount => ({
  ...row,
  createdAt: new Date(row.createdAt),
  updatedAt: new Date(row.updatedAt),
});

/** Async public account-store API, backed by serialized SQLite operations per project. */
@Injectable()
export class RuntimeAccountsStore {
  constructor(private readonly store: RuntimeStoreService) {}

  async transaction<T>(
    fn: (db: RuntimeSqliteTransaction) => Promise<T>,
  ): Promise<T> {
    const tx = new RuntimeSqliteTransaction(this.store);
    try {
      const result = await fn(tx);
      await tx.finish(true);
      return result;
    } catch (error) {
      await tx.finish(false).catch(() => undefined);
      throw error;
    }
  }

  private async query<T>(
    projectId: string,
    db: RuntimeSqliteTransaction | undefined,
    fn: (connection: DatabaseSync) => T,
  ): Promise<T> {
    return db
      ? fn(await db.use(projectId))
      : this.store.withDatabase(projectId, fn);
  }

  async listUsers(projectId: string): Promise<RuntimeAccount[]> {
    return this.query(projectId, undefined, (db) =>
      (
        db
          .prepare(
            `SELECT ${ACCOUNT_COLUMNS} FROM users
      ORDER BY (status = 'PENDING') DESC, employee_code ASC`,
          )
          .all() as unknown as AccountRow[]
      ).map(account),
    );
  }

  async findById(
    projectId: string,
    id: string,
    db?: RuntimeSqliteTransaction,
  ): Promise<RuntimeAccount | undefined> {
    return this.query(projectId, db, (connection) => {
      const row = connection
        .prepare(`SELECT ${ACCOUNT_COLUMNS} FROM users WHERE id = ?`)
        .get(id) as AccountRow | undefined;
      return row && account(row);
    });
  }

  async findByCode(
    projectId: string,
    employeeCode: string,
  ): Promise<RuntimeAccountWithHash | undefined> {
    return this.query(projectId, undefined, (db) => {
      const row = db
        .prepare(
          `SELECT ${ACCOUNT_COLUMNS}, password_hash AS passwordHash FROM users WHERE employee_code = ?`,
        )
        .get(employeeCode) as
        (AccountRow & { passwordHash: string }) | undefined;
      return row && { ...account(row), passwordHash: row.passwordHash };
    });
  }

  async createUser(
    projectId: string,
    data: NewRuntimeAccount,
  ): Promise<RuntimeAccount> {
    return this.query(projectId, undefined, (db) => {
      try {
        const row = db
          .prepare(
            `INSERT INTO users (id, employee_code, password_hash, department, workshop, role_id, status)
          VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING ${ACCOUNT_COLUMNS}`,
          )
          .get(
            randomUUID(),
            data.employeeCode,
            data.passwordHash,
            data.department,
            data.workshop,
            data.roleId,
            data.status,
          ) as AccountRow;
        return account(row);
      } catch (error) {
        if (
          typeof error === 'object' &&
          error !== null &&
          'message' in error &&
          typeof error.message === 'string' &&
          error.message.includes(
            'UNIQUE constraint failed: users.employee_code',
          )
        )
          throw new ConflictException(
            'This employee code already has an account',
          );
        throw error;
      }
    });
  }

  async updateUser(
    projectId: string,
    id: string,
    patch: RuntimeAccountPatch,
  ): Promise<RuntimeAccount | undefined> {
    return this.query(projectId, undefined, (db) =>
      sqliteTransaction(db, () => {
        const columns = {
          department: patch.department,
          workshop: patch.workshop,
          role_id: patch.roleId,
          status: patch.status,
          password_hash: patch.passwordHash,
        };
        const sets = ['updated_at = ?'];
        const values: SQLInputValue[] = [new Date().toISOString()];
        for (const [column, value] of Object.entries(columns)) {
          if (value === undefined) continue;
          sets.push(`${column} = ?`);
          values.push(value);
        }
        if (patch.revokeTokens) sets.push('token_version = token_version + 1');
        const row = db
          .prepare(
            `UPDATE users SET ${sets.join(', ')} WHERE id = ? RETURNING ${ACCOUNT_COLUMNS}`,
          )
          .get(...values, id) as AccountRow | undefined;
        if (row && patch.revokeTokens)
          db.prepare('DELETE FROM refresh_tokens WHERE user_id = ?').run(id);
        return row && account(row);
      }),
    );
  }

  async deleteUser(projectId: string, id: string): Promise<boolean> {
    return this.query(
      projectId,
      undefined,
      (db) =>
        Number(db.prepare('DELETE FROM users WHERE id = ?').run(id).changes) >
        0,
    );
  }

  async countByRole(projectId: string): Promise<Map<string, number>> {
    return this.query(projectId, undefined, (db) => {
      const rows = db
        .prepare(
          'SELECT role_id, count(*) AS count FROM users GROUP BY role_id',
        )
        .all();
      return new Map(
        rows.map((row) => [String(row.role_id), Number(row.count)]),
      );
    });
  }

  async organization(
    projectId: string,
  ): Promise<{ departments: string[]; workshops: string[] }> {
    return this.query(projectId, undefined, (db) => {
      const rows = db
        .prepare(
          `SELECT DISTINCT 'department' AS kind, department AS value FROM users WHERE department IS NOT NULL
        UNION SELECT DISTINCT 'workshop', workshop FROM users WHERE workshop IS NOT NULL ORDER BY 2`,
        )
        .all();
      return {
        departments: rows
          .filter((r) => r.kind === 'department')
          .map((r) => String(r.value)),
        workshops: rows
          .filter((r) => r.kind === 'workshop')
          .map((r) => String(r.value)),
      };
    });
  }

  async insertRefreshToken(
    projectId: string,
    token: {
      userId: string;
      familyId: string;
      tokenHash: string;
      expiresAt: Date;
    },
    db?: RuntimeSqliteTransaction,
  ): Promise<void> {
    await this.query(projectId, db, (connection) => {
      connection
        .prepare(
          'INSERT INTO refresh_tokens (id, user_id, family_id, token_hash, expires_at) VALUES (?, ?, ?, ?, ?)',
        )
        .run(
          randomUUID(),
          token.userId,
          token.familyId,
          token.tokenHash,
          token.expiresAt.toISOString(),
        );
    });
  }

  async findRefreshToken(
    projectId: string,
    tokenHash: string,
  ): Promise<RuntimeRefreshTokenRow | undefined> {
    return this.query(projectId, undefined, (db) => {
      const row = db
        .prepare(
          `SELECT id, user_id AS userId, family_id AS familyId,
        expires_at AS expiresAt, used_at AS usedAt FROM refresh_tokens WHERE token_hash = ?`,
        )
        .get(tokenHash);
      return row
        ? {
            id: String(row.id),
            userId: String(row.userId),
            familyId: String(row.familyId),
            expiresAt: new Date(String(row.expiresAt)),
            usedAt: row.usedAt ? new Date(String(row.usedAt)) : null,
          }
        : undefined;
    });
  }

  async consumeRefreshToken(
    projectId: string,
    id: string,
    db?: RuntimeSqliteTransaction,
  ): Promise<boolean> {
    return this.query(
      projectId,
      db,
      (connection) =>
        Number(
          connection
            .prepare(
              'UPDATE refresh_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL',
            )
            .run(new Date().toISOString(), id).changes,
        ) === 1,
    );
  }

  async deleteTokenFamily(projectId: string, familyId: string): Promise<void> {
    await this.query(projectId, undefined, (db) => {
      db.prepare('DELETE FROM refresh_tokens WHERE family_id = ?').run(
        familyId,
      );
    });
  }

  async pruneTokens(projectId: string, userId: string): Promise<void> {
    await this.query(projectId, undefined, (db) => {
      db.prepare(
        'DELETE FROM refresh_tokens WHERE user_id = ? AND (expires_at <= ? OR used_at < ?)',
      ).run(
        userId,
        new Date().toISOString(),
        new Date(Date.now() - 86400000).toISOString(),
      );
    });
  }

  async logEvent(
    projectId: string,
    event: {
      userId?: string | null;
      employeeCode?: string | null;
      action: string;
      ipAddress?: string | null;
      detail?: Prisma.InputJsonValue;
    },
  ): Promise<void> {
    await this.query(projectId, undefined, (db) => {
      db.prepare(
        'INSERT INTO auth_events (id, user_id, employee_code, action, ip_address, detail) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(
        randomUUID(),
        event.userId ?? null,
        event.employeeCode ?? null,
        event.action,
        event.ipAddress?.slice(0, 100) ?? null,
        JSON.stringify(event.detail ?? {}),
      );
    });
  }

  async countFailures(
    projectId: string,
    employeeCode: string,
    since: Date,
  ): Promise<number> {
    return this.query(projectId, undefined, (db) =>
      Number(
        db
          .prepare(
            `SELECT count(*) AS count FROM auth_events
      WHERE employee_code = ? AND action = 'login_failed' AND created_at >= ?`,
          )
          .get(employeeCode, since.toISOString())?.count ?? 0,
      ),
    );
  }

  async listEvents(
    projectId: string,
    userId: string,
    limit: number,
  ): Promise<RuntimeAuthEvent[]> {
    return this.query(projectId, undefined, (db) =>
      db
        .prepare(
          `SELECT id, user_id AS userId, employee_code AS employeeCode,
      action, ip_address AS ipAddress, detail, created_at AS createdAt FROM auth_events WHERE user_id = ?
      ORDER BY created_at DESC LIMIT ?`,
        )
        .all(userId, limit)
        .map((row) => ({
          id: String(row.id),
          userId: row.userId === null ? null : String(row.userId),
          employeeCode:
            row.employeeCode === null ? null : String(row.employeeCode),
          action: String(row.action),
          ipAddress: row.ipAddress === null ? null : String(row.ipAddress),
          detail: JSON.parse(String(row.detail)) as Prisma.JsonValue,
          createdAt: new Date(String(row.createdAt)),
        })),
    );
  }
}
