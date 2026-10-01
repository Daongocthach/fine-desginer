BEGIN;
-- Reusable designer components (symbols): a group of widgets saved per project
-- and inserted from the designer palette. No backfill: the table starts empty.
CREATE TABLE IF NOT EXISTS "project_symbols" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "category" VARCHAR(100),
    "description" TEXT,
    "definition" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "project_symbols_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "project_symbols_project_id_fkey"
        FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
-- Unique per project; also serves listing a project's symbols.
CREATE UNIQUE INDEX IF NOT EXISTS "project_symbols_project_id_name_key"
    ON "project_symbols"("project_id", "name");
COMMIT;
