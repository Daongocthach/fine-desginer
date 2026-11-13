-- Same as designer-server/prisma/migrations/20261115000000_project_runtime_favicon/migration.sql.
-- Favicon of the project's runtime (an uploaded PNG under /uploads/projects/<id>/).
-- Null: the FinePro logo bundled in the Runtime template.
ALTER TABLE "projects" ADD COLUMN "runtime_favicon_url" VARCHAR(2048);
