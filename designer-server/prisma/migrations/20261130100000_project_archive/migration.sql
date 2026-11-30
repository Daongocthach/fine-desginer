-- Same as database/migrations/060_project_archive.sql.
-- Archived projects: filed under the Archive tab of the project list; running and publishing are unaffected. Null: not archived.
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMPTZ(6);
