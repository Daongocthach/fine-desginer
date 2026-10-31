import { ConflictException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { runtimeSchema } from './runtime-schema';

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

const ACCOUNT_COLUMNS = Prisma.sql`"id", "employee_code" AS "employeeCode", "department", "workshop",
  "role_id" AS "roleId", "status", "token_version" AS "tokenVersion",
  "created_at" AS "createdAt", "updated_at" AS "updatedAt"`;

type Db = Pick<Prisma.TransactionClient, '$queryRaw' | '$executeRaw'>;

/**
 * Runtime accounts, refresh tokens and sign-in events of one project, stored
 * in the project schema (`proj_<id>`). All SQL is parameterized; the schema
 * name comes from the validated project id.
 */
@Injectable()
export class RuntimeAccountsStore {
  constructor(private readonly prisma: PrismaService) {}

  /** Runs `fn` in one transaction (e.g. token rotation). */
  transaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => fn(tx));
  }

  async listUsers(projectId: string): Promise<RuntimeAccount[]> {
    const s = runtimeSchema(projectId);
    return this.prisma.$queryRaw<RuntimeAccount[]>`
      SELECT ${ACCOUNT_COLUMNS} FROM ${s}."users"
      ORDER BY ("status" = 'PENDING') DESC, "employee_code" ASC`;
  }

  async findById(
    projectId: string,
    id: string,
    db: Db = this.prisma,
  ): Promise<RuntimeAccount | undefined> {
    const s = runtimeSchema(projectId);
    const rows = await db.$queryRaw<RuntimeAccount[]>`
      SELECT ${ACCOUNT_COLUMNS} FROM ${s}."users" WHERE "id" = ${id}::uuid`;
    return rows[0];
  }

  async findByCode(
    projectId: string,
    employeeCode: string,
  ): Promise<RuntimeAccountWithHash | undefined> {
    const s = runtimeSchema(projectId);
    const rows = await this.prisma.$queryRaw<RuntimeAccountWithHash[]>`
      SELECT ${ACCOUNT_COLUMNS}, "password_hash" AS "passwordHash"
      FROM ${s}."users" WHERE "employee_code" = ${employeeCode}`;
    return rows[0];
  }

  /** Employee codes are unique per project (409). */
  async createUser(
    projectId: string,
    data: NewRuntimeAccount,
  ): Promise<RuntimeAccount> {
    const s = runtimeSchema(projectId);
    try {
      const rows = await this.prisma.$queryRaw<RuntimeAccount[]>`
        INSERT INTO ${s}."users" ("employee_code", "password_hash", "department", "workshop", "role_id", "status")
        VALUES (${data.employeeCode}, ${data.passwordHash}, ${data.department}, ${data.workshop}, ${data.roleId}::uuid, ${data.status})
        RETURNING ${ACCOUNT_COLUMNS}`;
      return rows[0];
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException(
          'This employee code already has an account',
        );
      throw error;
    }
  }

  /** Undefined when the account does not exist. Revoking also deletes its refresh tokens. */
  async updateUser(
    projectId: string,
    id: string,
    patch: RuntimeAccountPatch,
  ): Promise<RuntimeAccount | undefined> {
    const s = runtimeSchema(projectId);
    const sets: Prisma.Sql[] = [Prisma.sql`"updated_at" = CURRENT_TIMESTAMP`];
    if (patch.department !== undefined)
      sets.push(Prisma.sql`"department" = ${patch.department}`);
    if (patch.workshop !== undefined)
      sets.push(Prisma.sql`"workshop" = ${patch.workshop}`);
    if (patch.roleId !== undefined)
      sets.push(Prisma.sql`"role_id" = ${patch.roleId}::uuid`);
    if (patch.status !== undefined)
      sets.push(Prisma.sql`"status" = ${patch.status}`);
    if (patch.passwordHash !== undefined)
      sets.push(Prisma.sql`"password_hash" = ${patch.passwordHash}`);
    if (patch.revokeTokens)
      sets.push(Prisma.sql`"token_version" = "token_version" + 1`);
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<RuntimeAccount[]>`
        UPDATE ${s}."users" SET ${Prisma.join(sets, ', ')}
        WHERE "id" = ${id}::uuid RETURNING ${ACCOUNT_COLUMNS}`;
      if (rows[0] && patch.revokeTokens)
        await tx.$executeRaw`DELETE FROM ${s}."refresh_tokens" WHERE "user_id" = ${id}::uuid`;
      return rows[0];
    });
  }

  async deleteUser(projectId: string, id: string): Promise<boolean> {
    const s = runtimeSchema(projectId);
    const count = await this.prisma
      .$executeRaw`DELETE FROM ${s}."users" WHERE "id" = ${id}::uuid`;
    return count > 0;
  }

  /** Accounts per role id. */
  async countByRole(projectId: string): Promise<Map<string, number>> {
    const s = runtimeSchema(projectId);
    const rows = await this.prisma.$queryRaw<
      Array<{ roleId: string; count: bigint }>
    >`
      SELECT "role_id" AS "roleId", count(*) AS "count" FROM ${s}."users" GROUP BY "role_id"`;
    return new Map(rows.map((row) => [row.roleId, Number(row.count)]));
  }

  /** Distinct departments and workshops, for suggestions in the forms. */
  async organization(
    projectId: string,
  ): Promise<{ departments: string[]; workshops: string[] }> {
    const s = runtimeSchema(projectId);
    const rows = await this.prisma.$queryRaw<
      Array<{ kind: string; value: string }>
    >`
      SELECT DISTINCT 'department' AS "kind", "department" AS "value" FROM ${s}."users" WHERE "department" IS NOT NULL
      UNION
      SELECT DISTINCT 'workshop', "workshop" FROM ${s}."users" WHERE "workshop" IS NOT NULL
      ORDER BY 2`;
    return {
      departments: rows
        .filter((row) => row.kind === 'department')
        .map((row) => row.value),
      workshops: rows
        .filter((row) => row.kind === 'workshop')
        .map((row) => row.value),
    };
  }

  // Refresh tokens.

  async insertRefreshToken(
    projectId: string,
    token: {
      userId: string;
      familyId: string;
      tokenHash: string;
      expiresAt: Date;
    },
    db: Db = this.prisma,
  ): Promise<void> {
    const s = runtimeSchema(projectId);
    await db.$executeRaw`
      INSERT INTO ${s}."refresh_tokens" ("user_id", "family_id", "token_hash", "expires_at")
      VALUES (${token.userId}::uuid, ${token.familyId}::uuid, ${token.tokenHash}, ${token.expiresAt})`;
  }

  async findRefreshToken(
    projectId: string,
    tokenHash: string,
  ): Promise<RuntimeRefreshTokenRow | undefined> {
    const s = runtimeSchema(projectId);
    const rows = await this.prisma.$queryRaw<RuntimeRefreshTokenRow[]>`
      SELECT "id", "user_id" AS "userId", "family_id" AS "familyId", "expires_at" AS "expiresAt", "used_at" AS "usedAt"
      FROM ${s}."refresh_tokens" WHERE "token_hash" = ${tokenHash}`;
    return rows[0];
  }

  /** Marks the token used; false when another request used it first (reuse). */
  async consumeRefreshToken(
    projectId: string,
    id: string,
    db: Db = this.prisma,
  ): Promise<boolean> {
    const s = runtimeSchema(projectId);
    const count = await db.$executeRaw`
      UPDATE ${s}."refresh_tokens" SET "used_at" = CURRENT_TIMESTAMP
      WHERE "id" = ${id}::uuid AND "used_at" IS NULL`;
    return count === 1;
  }

  async deleteTokenFamily(projectId: string, familyId: string): Promise<void> {
    const s = runtimeSchema(projectId);
    await this.prisma
      .$executeRaw`DELETE FROM ${s}."refresh_tokens" WHERE "family_id" = ${familyId}::uuid`;
  }

  /** Expired and used tokens of the account are kept only until its next sign-in. */
  async pruneTokens(projectId: string, userId: string): Promise<void> {
    const s = runtimeSchema(projectId);
    await this.prisma.$executeRaw`
      DELETE FROM ${s}."refresh_tokens"
      WHERE "user_id" = ${userId}::uuid
        AND ("expires_at" <= CURRENT_TIMESTAMP OR "used_at" < CURRENT_TIMESTAMP - INTERVAL '1 day')`;
  }

  // Sign-in events.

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
    const s = runtimeSchema(projectId);
    await this.prisma.$executeRaw`
      INSERT INTO ${s}."auth_events" ("user_id", "employee_code", "action", "ip_address", "detail")
      VALUES (${event.userId ?? null}::uuid, ${event.employeeCode ?? null}, ${event.action},
              ${event.ipAddress?.slice(0, 100) ?? null}, ${JSON.stringify(event.detail ?? {})}::jsonb)`;
  }

  async countFailures(
    projectId: string,
    employeeCode: string,
    since: Date,
  ): Promise<number> {
    const s = runtimeSchema(projectId);
    const rows = await this.prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT count(*) AS "count" FROM ${s}."auth_events"
      WHERE "employee_code" = ${employeeCode} AND "action" = 'login_failed' AND "created_at" >= ${since}`;
    return Number(rows[0]?.count ?? 0);
  }

  async listEvents(
    projectId: string,
    userId: string,
    limit: number,
  ): Promise<RuntimeAuthEvent[]> {
    const s = runtimeSchema(projectId);
    return this.prisma.$queryRaw<RuntimeAuthEvent[]>`
      SELECT "id", "user_id" AS "userId", "employee_code" AS "employeeCode", "action",
             "ip_address" AS "ipAddress", "detail", "created_at" AS "createdAt"
      FROM ${s}."auth_events" WHERE "user_id" = ${userId}::uuid
      ORDER BY "created_at" DESC LIMIT ${limit}`;
  }
}

/** Postgres unique violation raised through `$queryRaw`. */
function isUniqueViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === 'P2002') return true;
  const meta = error.meta as { code?: string } | undefined;
  return error.code === 'P2010' && meta?.code === '23505';
}
