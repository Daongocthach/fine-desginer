-- Runtime-equivalent migration: designer-server/prisma/migrations/20261007000000_add_project_runtime_auth
BEGIN;
-- Per-project runtime accounts: roles, users and refresh-token sessions, separate
-- from designer users. Widgets restrict visibility with config.access.allowedRoleIds
-- (JSON, no column). Existing projects keep the current behaviour
-- (runtime_auth_mode = 'DESIGNER') and get the three default roles.
ALTER TABLE "projects"
    ADD COLUMN "runtime_auth_mode" VARCHAR(20) NOT NULL DEFAULT 'DESIGNER',
    ADD COLUMN "runtime_allow_register" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "runtime_default_role_id" UUID;
ALTER TABLE "projects" ADD CONSTRAINT "projects_runtime_auth_mode_check"
    CHECK ("runtime_auth_mode" IN ('DESIGNER', 'PROJECT', 'PUBLIC'));

CREATE TABLE "project_runtime_roles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "can_write" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_runtime_roles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "project_runtime_users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "username" VARCHAR(100) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "display_name" VARCHAR(150),
    "role_id" UUID NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_runtime_users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "project_runtime_users_status_check" CHECK ("status" IN ('PENDING', 'ACTIVE', 'DISABLED'))
);

CREATE TABLE "project_runtime_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "user_agent" VARCHAR(500),
    "ip_address" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_runtime_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "project_runtime_refresh_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "session_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_runtime_refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- Role codes are unique per project; roles are listed in sort order.
CREATE UNIQUE INDEX "uq_project_runtime_roles_project_code" ON "project_runtime_roles"("project_id", "code");
CREATE INDEX "idx_project_runtime_roles_project_sort" ON "project_runtime_roles"("project_id", "sort_order");
-- Login looks users up by project and username.
CREATE UNIQUE INDEX "uq_project_runtime_users_project_username" ON "project_runtime_users"("project_id", "username");
-- Restrict check when a role is deleted.
CREATE INDEX "idx_project_runtime_users_role_id" ON "project_runtime_users"("role_id");
CREATE INDEX "idx_project_runtime_sessions_user_id" ON "project_runtime_sessions"("user_id");
CREATE INDEX "idx_project_runtime_sessions_expires_at" ON "project_runtime_sessions"("expires_at");
CREATE UNIQUE INDEX "project_runtime_refresh_tokens_token_hash_key" ON "project_runtime_refresh_tokens"("token_hash");
CREATE INDEX "idx_project_runtime_refresh_tokens_session_id" ON "project_runtime_refresh_tokens"("session_id");

ALTER TABLE "project_runtime_roles" ADD CONSTRAINT "project_runtime_roles_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "project_runtime_users" ADD CONSTRAINT "project_runtime_users_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
-- A role with users cannot be deleted; reassign the users first.
ALTER TABLE "project_runtime_users" ADD CONSTRAINT "project_runtime_users_role_id_fkey"
    FOREIGN KEY ("role_id") REFERENCES "project_runtime_roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
ALTER TABLE "project_runtime_sessions" ADD CONSTRAINT "project_runtime_sessions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "project_runtime_users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "project_runtime_refresh_tokens" ADD CONSTRAINT "project_runtime_refresh_tokens_session_id_fkey"
    FOREIGN KEY ("session_id") REFERENCES "project_runtime_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "projects" ADD CONSTRAINT "projects_runtime_default_role_id_fkey"
    FOREIGN KEY ("runtime_default_role_id") REFERENCES "project_runtime_roles"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- Backfill: default roles for every existing project (new projects get them from the server).
INSERT INTO "project_runtime_roles" ("project_id", "code", "name", "can_write", "sort_order")
SELECT p."id", r."code", r."name", r."can_write", r."sort_order"
FROM "projects" p
CROSS JOIN (VALUES
    ('VIEWER', 'Viewer', false, 10),
    ('OPERATOR', 'Operator', true, 20),
    ('SUPERVISOR', 'Supervisor', true, 30)
) AS r("code", "name", "can_write", "sort_order")
ON CONFLICT ("project_id", "code") DO NOTHING;
COMMIT;
