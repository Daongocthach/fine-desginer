-- ==========================================================================
-- FINE Designer - Project catalog fields
-- Adds a stable human-readable code, optional thumbnail and constrained status.
-- Existing project codes are backfilled automatically from project_code_seq.
-- Any legacy/unknown status is normalized to ACTIVE.
-- ==========================================================================

BEGIN;

CREATE TYPE "ProjectStatus" AS ENUM ('ACTIVE', 'WARNING', 'OFFLINE', 'ARCHIVED');

CREATE SEQUENCE project_code_seq START 1;

ALTER TABLE projects
    ADD COLUMN code VARCHAR(50) NOT NULL
        DEFAULT ('PRJ-' || LPAD(nextval('project_code_seq')::text, 6, '0')),
    ADD COLUMN thumbnail_url VARCHAR(2048);

ALTER TABLE projects ALTER COLUMN status DROP DEFAULT;
ALTER TABLE projects
    ALTER COLUMN status TYPE "ProjectStatus"
    USING (
        CASE UPPER(status)
            WHEN 'ACTIVE' THEN 'ACTIVE'
            WHEN 'WARNING' THEN 'WARNING'
            WHEN 'OFFLINE' THEN 'OFFLINE'
            WHEN 'ARCHIVED' THEN 'ARCHIVED'
            ELSE 'ACTIVE'
        END
    )::"ProjectStatus";
ALTER TABLE projects ALTER COLUMN status SET DEFAULT 'ACTIVE';

CREATE UNIQUE INDEX projects_code_key ON projects(code);
CREATE INDEX idx_projects_status ON projects(status);

ALTER SEQUENCE project_code_seq OWNED BY projects.code;

COMMIT;
