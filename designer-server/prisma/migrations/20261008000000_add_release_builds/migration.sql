-- Release builds: every publication (release) gets a Runtime dist built by the
-- background worker. The release row is the build job:
--   QUEUED -> BUILDING -> READY | FAILED
-- Releases published before this migration have no dist and are LEGACY: they
-- stay servable (shared Runtime template) and can be built later.

ALTER TABLE "project_publications"
  ADD COLUMN "status" VARCHAR(20) NOT NULL DEFAULT 'LEGACY',
  ADD COLUMN "activate_on_ready" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "build_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "build_error" VARCHAR(2000),
  ADD COLUMN "build_queued_at" TIMESTAMPTZ(6),
  ADD COLUMN "build_started_at" TIMESTAMPTZ(6),
  ADD COLUMN "build_finished_at" TIMESTAMPTZ(6),
  ADD COLUMN "build_lease_until" TIMESTAMPTZ(6),
  ADD COLUMN "build_worker" VARCHAR(100),
  ADD COLUMN "runtime_version" VARCHAR(100),
  ADD COLUMN "artifact_checksum" VARCHAR(64),
  ADD COLUMN "artifact_size" BIGINT,
  -- Non-runtime data needed to rebuild/export the release (tags, connection names,
  -- runtime roles, asset metadata). Never served to runtime viewers.
  ADD COLUMN "package_data" JSONB;

-- Existing rows were backfilled with LEGACY by the default above; new rows start queued.
ALTER TABLE "project_publications" ALTER COLUMN "status" SET DEFAULT 'QUEUED';

ALTER TABLE "project_publications"
  ADD CONSTRAINT "chk_project_publications_status"
  CHECK ("status" IN ('QUEUED', 'BUILDING', 'READY', 'FAILED', 'LEGACY'));

-- Worker claim (oldest queued first) and lease recovery.
CREATE INDEX "idx_project_publications_status_queued" ON "project_publications"("status", "build_queued_at");
