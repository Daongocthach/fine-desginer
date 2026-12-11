-- Equivalent to Prisma 20261211000000_project_runtime_simulation; apply only one migration system.
-- Whether SIMULATOR tags keep changing on the runtime; off (default) freezes them at their initial value there.
ALTER TABLE projects ADD COLUMN IF NOT EXISTS runtime_simulation BOOLEAN NOT NULL DEFAULT false;
