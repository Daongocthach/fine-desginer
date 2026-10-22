-- Same as designer-server/prisma/migrations/20261026000000_runtime_independent_accounts/migration.sql.
-- Runtime independent of the designer:
-- * runtime roles carry permission codes and a startup screen (design data,
--   published with each release);
-- * designer accounts no longer open the runtime (mode DESIGNER is removed);
-- * runtime accounts and refresh tokens move to one schema per project
--   (proj_<project id without dashes>), managed by the server's RuntimeStore
--   (version 1 below is identical to its migration 1).
-- Expand-only (sites may roll back): the old account tables and can_write
-- are no longer used but kept; a later release drops them.

-- 1. Roles: permissions, startup screen, system flag.
ALTER TABLE "project_runtime_roles"
    ADD COLUMN "permissions" TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN "startup_screen_id" UUID,
    ADD COLUMN "is_system" BOOLEAN NOT NULL DEFAULT false;
-- can_write allowed tag writes and alarm acknowledgement.
UPDATE "project_runtime_roles" SET "permissions" = ARRAY['tags.write', 'alarms.ack'] WHERE "can_write";
UPDATE "project_runtime_roles"
SET "permissions" = "permissions" || ARRAY['users.view', 'users.manage']
WHERE "code" = 'SUPERVISOR';
UPDATE "project_runtime_roles" SET "is_system" = true WHERE "code" IN ('VIEWER', 'OPERATOR', 'SUPERVISOR');
-- Old accounts keep their rows but must not block deleting a role.
ALTER TABLE "project_runtime_users" DROP CONSTRAINT IF EXISTS "project_runtime_users_role_id_fkey";
ALTER TABLE "project_runtime_roles" ADD CONSTRAINT "project_runtime_roles_startup_screen_id_fkey"
    FOREIGN KEY ("startup_screen_id") REFERENCES "screens"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- 2. Project runtime settings: approval, token lifetimes, no DESIGNER mode.
ALTER TABLE "projects"
    ADD COLUMN "runtime_require_approval" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "runtime_access_token_ttl_minutes" INTEGER NOT NULL DEFAULT 15,
    ADD COLUMN "runtime_refresh_token_ttl_days" INTEGER NOT NULL DEFAULT 7;
ALTER TABLE "projects" ADD CONSTRAINT "projects_runtime_access_token_ttl_check"
    CHECK ("runtime_access_token_ttl_minutes" BETWEEN 1 AND 1440);
ALTER TABLE "projects" ADD CONSTRAINT "projects_runtime_refresh_token_ttl_check"
    CHECK ("runtime_refresh_token_ttl_days" BETWEEN 1 AND 365);
ALTER TABLE "projects" DROP CONSTRAINT "projects_runtime_auth_mode_check";
UPDATE "projects" SET "runtime_auth_mode" = 'PROJECT' WHERE "runtime_auth_mode" = 'DESIGNER';
ALTER TABLE "projects" ALTER COLUMN "runtime_auth_mode" SET DEFAULT 'PROJECT';
ALTER TABLE "projects" ADD CONSTRAINT "projects_runtime_auth_mode_check"
    CHECK ("runtime_auth_mode" IN ('PROJECT', 'PUBLIC'));

-- 3. One schema per project with its runtime accounts (RuntimeStore migration 1).
DO $migration$
DECLARE
    project RECORD;
    s TEXT;
BEGIN
    FOR project IN SELECT "id" FROM "projects" LOOP
        s := 'proj_' || replace(project."id"::text, '-', '');
        EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I', s);
        EXECUTE format($ddl$
            CREATE TABLE IF NOT EXISTS %1$I."_schema_migrations" (
                "version" INTEGER PRIMARY KEY,
                "applied_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS %1$I."users" (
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
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "users_employee_code_key" ON %1$I."users" ("employee_code");
            CREATE INDEX IF NOT EXISTS "users_role_id_idx" ON %1$I."users" ("role_id");
            CREATE TABLE IF NOT EXISTS %1$I."refresh_tokens" (
                "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                "user_id" UUID NOT NULL REFERENCES %1$I."users" ("id") ON DELETE CASCADE,
                "family_id" UUID NOT NULL,
                "token_hash" VARCHAR(64) NOT NULL,
                "expires_at" TIMESTAMPTZ(6) NOT NULL,
                "used_at" TIMESTAMPTZ(6),
                "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "refresh_tokens_token_hash_key" ON %1$I."refresh_tokens" ("token_hash");
            CREATE INDEX IF NOT EXISTS "refresh_tokens_user_id_idx" ON %1$I."refresh_tokens" ("user_id");
            CREATE INDEX IF NOT EXISTS "refresh_tokens_family_id_idx" ON %1$I."refresh_tokens" ("family_id");
            CREATE TABLE IF NOT EXISTS %1$I."auth_events" (
                "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                "user_id" UUID REFERENCES %1$I."users" ("id") ON DELETE SET NULL,
                "employee_code" VARCHAR(50),
                "action" VARCHAR(40) NOT NULL,
                "ip_address" VARCHAR(100),
                "detail" JSONB NOT NULL DEFAULT '{}',
                "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE INDEX IF NOT EXISTS "auth_events_user_created_idx" ON %1$I."auth_events" ("user_id", "created_at" DESC);
            CREATE INDEX IF NOT EXISTS "auth_events_code_action_created_idx" ON %1$I."auth_events" ("employee_code", "action", "created_at");
            INSERT INTO %1$I."_schema_migrations" ("version") VALUES (1) ON CONFLICT DO NOTHING;
        $ddl$, s);

        -- Accounts: the username becomes the employee code (upper-case); DISABLED becomes LOCKED.
        EXECUTE format($copy$
            INSERT INTO %1$I."users" ("id", "employee_code", "password_hash", "role_id", "status", "created_at", "updated_at")
            SELECT u."id", upper(u."username"), u."password_hash", u."role_id",
                   CASE u."status" WHEN 'DISABLED' THEN 'LOCKED' ELSE u."status" END,
                   u."created_at", u."updated_at"
            FROM "project_runtime_users" u
            WHERE u."project_id" = %2$L
            ON CONFLICT DO NOTHING
        $copy$, s, project."id");

        -- Valid refresh tokens keep their session as token family: signed-in operators stay signed in.
        EXECUTE format($copy$
            INSERT INTO %1$I."refresh_tokens" ("id", "user_id", "family_id", "token_hash", "expires_at", "created_at")
            SELECT t."id", ses."user_id", ses."id", t."token_hash", LEAST(t."expires_at", ses."expires_at"), t."created_at"
            FROM "project_runtime_refresh_tokens" t
            JOIN "project_runtime_sessions" ses ON ses."id" = t."session_id"
            JOIN "project_runtime_users" u ON u."id" = ses."user_id"
            WHERE u."project_id" = %2$L
              AND t."used_at" IS NULL AND t."revoked_at" IS NULL AND ses."revoked_at" IS NULL
              AND LEAST(t."expires_at", ses."expires_at") > CURRENT_TIMESTAMP
            ON CONFLICT DO NOTHING
        $copy$, s, project."id");
    END LOOP;
END
$migration$;
