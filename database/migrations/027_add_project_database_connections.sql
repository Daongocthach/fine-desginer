-- Runtime-equivalent migration: designer-server/prisma/migrations/20261011000000_add_project_database_connections
BEGIN;

-- External database connections per project (phase 1: configuration and connection test).
-- Passwords are AES-256-GCM ciphertext (key: DATABASE_CONNECTIONS_ENCRYPTION_KEY); new table, no backfill.
CREATE TABLE IF NOT EXISTS "project_database_connections" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "name_key" VARCHAR(150) NOT NULL,
    "type" VARCHAR(20) NOT NULL,
    "host" VARCHAR(253) NOT NULL,
    "port" INTEGER NOT NULL,
    "database_name" VARCHAR(128) NOT NULL,
    "username" VARCHAR(128) NOT NULL,
    "encrypted_password" TEXT NOT NULL,
    "encryption_version" SMALLINT NOT NULL DEFAULT 1,
    "tls_enabled" BOOLEAN NOT NULL DEFAULT false,
    "tls_verify_certificate" BOOLEAN NOT NULL DEFAULT true,
    "connect_timeout_ms" INTEGER NOT NULL DEFAULT 10000,
    "config_version" INTEGER NOT NULL DEFAULT 1,
    "last_test_status" VARCHAR(20),
    "last_tested_at" TIMESTAMPTZ(6),
    "last_test_duration_ms" INTEGER,
    "last_test_error_code" VARCHAR(50),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "project_database_connections_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "project_database_connections_project_id_fkey" FOREIGN KEY ("project_id")
        REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT "project_database_connections_type_check"
        CHECK ("type" IN ('POSTGRESQL', 'MYSQL', 'SQL_SERVER')),
    CONSTRAINT "project_database_connections_port_check" CHECK ("port" BETWEEN 1 AND 65535),
    CONSTRAINT "project_database_connections_connect_timeout_check"
        CHECK ("connect_timeout_ms" BETWEEN 1000 AND 60000 AND "connect_timeout_ms" % 1000 = 0),
    CONSTRAINT "project_database_connections_last_test_status_check"
        CHECK ("last_test_status" IS NULL OR "last_test_status" IN ('SUCCESS', 'FAILED')),
    CONSTRAINT "project_database_connections_config_version_check" CHECK ("config_version" >= 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_project_database_connections_project_name_key"
    ON "project_database_connections"("project_id", "name_key");
CREATE INDEX IF NOT EXISTS "idx_project_database_connections_project_name"
    ON "project_database_connections"("project_id", "name", "id");

COMMIT;
