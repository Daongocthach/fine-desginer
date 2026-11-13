-- Same as database/migrations/057_project_runtime_favicon.sql.
-- Favicon of the project's runtime (an uploaded PNG under /uploads/projects/<id>/).
-- Null: the FinePro logo bundled in the Runtime template.
ALTER TABLE "projects" ADD COLUMN "runtime_favicon_url" VARCHAR(2048);
