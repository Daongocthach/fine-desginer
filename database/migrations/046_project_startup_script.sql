-- Same as designer-server/prisma/migrations/20261030000000_project_startup_script/migration.sql.
-- The server runs one function of a project script once when the project
-- starts (startup script). Project-level event handlers (RUNTIME_START and
-- TAG_CHANGE, screen_id null) ran in every open runtime and are retired:
-- the API no longer accepts them and the remaining rows are removed.
ALTER TABLE "projects" ADD COLUMN "startup_script_id" UUID;
ALTER TABLE "projects" ADD COLUMN "startup_function" VARCHAR(100);
ALTER TABLE "projects" ADD CONSTRAINT "projects_startup_script_id_fkey"
    FOREIGN KEY ("startup_script_id") REFERENCES "project_code_assets"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
DELETE FROM "event_handlers" WHERE "screen_id" IS NULL;
