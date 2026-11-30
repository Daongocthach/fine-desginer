-- Equivalent to Prisma 20261130100000_project_archive; apply only one migration system.
-- Archived projects: filed under the Archive tab of the project list; running and publishing are unaffected. Null: not archived.
ALTER TABLE projects ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ(6);
