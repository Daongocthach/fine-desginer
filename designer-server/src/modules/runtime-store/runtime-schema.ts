import { Prisma } from '@prisma/client';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Schema of a project's runtime data: `proj_<project id without dashes>`.
 * Only ever built from a validated UUID, so it is safe as an identifier.
 */
export function runtimeSchemaName(projectId: string): string {
  if (!UUID.test(projectId)) throw new Error('Invalid project id');
  return `proj_${projectId.replace(/-/g, '').toLowerCase()}`;
}

/** `"proj_…"` as a raw SQL fragment for `Prisma.sql`. */
export function runtimeSchema(projectId: string): Prisma.Sql {
  return Prisma.raw(`"${runtimeSchemaName(projectId)}"`);
}

/**
 * Migrations of every project schema, in order. `{s}` is the quoted schema.
 * Never edit an applied migration: add the next version. Version 1 is also
 * applied to existing projects by the Prisma migration
 * `20261026000000_runtime_independent_accounts`.
 */
export const RUNTIME_SCHEMA_MIGRATIONS: ReadonlyArray<{
  version: number;
  statements: string[];
}> = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS {s}."users" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "employee_code" VARCHAR(50) NOT NULL,
        "password_hash" TEXT NOT NULL,
        "department" VARCHAR(150),
        "workshop" VARCHAR(150),
        "role_id" UUID NOT NULL,
        "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
        "token_version" INTEGER NOT NULL DEFAULT 0,
        "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "users_status_check" CHECK ("status" IN ('PENDING', 'ACTIVE', 'LOCKED'))
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "users_employee_code_key" ON {s}."users" ("employee_code")`,
      `CREATE INDEX IF NOT EXISTS "users_role_id_idx" ON {s}."users" ("role_id")`,
      `CREATE TABLE IF NOT EXISTS {s}."refresh_tokens" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" UUID NOT NULL REFERENCES {s}."users" ("id") ON DELETE CASCADE,
        "family_id" UUID NOT NULL,
        "token_hash" VARCHAR(64) NOT NULL,
        "expires_at" TIMESTAMPTZ(6) NOT NULL,
        "used_at" TIMESTAMPTZ(6),
        "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE UNIQUE INDEX IF NOT EXISTS "refresh_tokens_token_hash_key" ON {s}."refresh_tokens" ("token_hash")`,
      `CREATE INDEX IF NOT EXISTS "refresh_tokens_user_id_idx" ON {s}."refresh_tokens" ("user_id")`,
      `CREATE INDEX IF NOT EXISTS "refresh_tokens_family_id_idx" ON {s}."refresh_tokens" ("family_id")`,
      `CREATE TABLE IF NOT EXISTS {s}."auth_events" (
        "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "user_id" UUID REFERENCES {s}."users" ("id") ON DELETE SET NULL,
        "employee_code" VARCHAR(50),
        "action" VARCHAR(40) NOT NULL,
        "ip_address" VARCHAR(100),
        "detail" JSONB NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`,
      `CREATE INDEX IF NOT EXISTS "auth_events_user_created_idx" ON {s}."auth_events" ("user_id", "created_at" DESC)`,
      `CREATE INDEX IF NOT EXISTS "auth_events_code_action_created_idx" ON {s}."auth_events" ("employee_code", "action", "created_at")`,
    ],
  },
];

export const RUNTIME_SCHEMA_VERSION =
  RUNTIME_SCHEMA_MIGRATIONS[RUNTIME_SCHEMA_MIGRATIONS.length - 1].version;

type Db = Pick<
  Prisma.TransactionClient,
  '$executeRawUnsafe' | '$queryRawUnsafe'
>;

/**
 * Creates the project schema if needed and applies the missing migrations.
 * Run inside a transaction: the advisory lock serializes concurrent callers
 * (several API instances starting at once).
 */
export async function migrateRuntimeSchema(
  db: Db,
  projectId: string,
): Promise<void> {
  const name = runtimeSchemaName(projectId);
  const s = `"${name}"`;
  await db.$executeRawUnsafe(
    'SELECT pg_advisory_xact_lock(hashtext($1))',
    name,
  );
  await db.$executeRawUnsafe(`CREATE SCHEMA IF NOT EXISTS ${s}`);
  await db.$executeRawUnsafe(
    `CREATE TABLE IF NOT EXISTS ${s}."_schema_migrations" (
      "version" INTEGER PRIMARY KEY,
      "applied_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
  );
  const rows = await db.$queryRawUnsafe<Array<{ version: number | null }>>(
    `SELECT max("version") AS "version" FROM ${s}."_schema_migrations"`,
  );
  const current = Number(rows[0]?.version ?? 0);
  for (const migration of RUNTIME_SCHEMA_MIGRATIONS) {
    if (migration.version <= current) continue;
    for (const statement of migration.statements)
      await db.$executeRawUnsafe(statement.replaceAll('{s}', s));
    await db.$executeRawUnsafe(
      `INSERT INTO ${s}."_schema_migrations" ("version") VALUES ($1)`,
      migration.version,
    );
  }
}

/** Drops the project schema with every runtime account and token. */
export async function dropRuntimeSchema(
  db: Db,
  projectId: string,
): Promise<void> {
  await db.$executeRawUnsafe(
    `DROP SCHEMA IF EXISTS "${runtimeSchemaName(projectId)}" CASCADE`,
  );
}
