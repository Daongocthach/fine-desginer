-- Replace the project lifecycle/health statuses with operational states.
-- Existing ACTIVE/WARNING projects are considered running; all other values stop.
ALTER TYPE "ProjectStatus" RENAME TO "ProjectStatus_old";
CREATE TYPE "ProjectStatus" AS ENUM ('STOPPED', 'RUNNING');

ALTER TABLE "projects" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "projects"
  ALTER COLUMN "status" TYPE "ProjectStatus"
  USING (
    CASE
      WHEN "status"::text IN ('ACTIVE', 'WARNING') THEN 'RUNNING'
      ELSE 'STOPPED'
    END
  )::"ProjectStatus";
ALTER TABLE "projects" ALTER COLUMN "status" SET DEFAULT 'STOPPED';

DROP TYPE "ProjectStatus_old";
