-- Same as database/migrations/063_project_runtime_simulation.sql.
-- Whether SIMULATOR tags keep changing on the runtime; off (default) freezes them at their initial value there.
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "runtime_simulation" BOOLEAN NOT NULL DEFAULT false;
