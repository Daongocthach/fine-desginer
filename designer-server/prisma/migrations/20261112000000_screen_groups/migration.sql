BEGIN;

-- Screen groups: one level of folders per project. Screens keep their order
-- inside their group (or the ungrouped list) through sort_order.
CREATE TABLE IF NOT EXISTS "screen_groups" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "collapsed" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
  CONSTRAINT "screen_groups_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "screen_groups_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE INDEX IF NOT EXISTS "idx_screen_groups_project_id" ON "screen_groups"("project_id");

ALTER TABLE "screens" ADD COLUMN IF NOT EXISTS "group_id" UUID;
ALTER TABLE "screens" ADD COLUMN IF NOT EXISTS "sort_order" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "screens" DROP CONSTRAINT IF EXISTS "screens_group_id_fkey";
ALTER TABLE "screens" ADD CONSTRAINT "screens_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "screen_groups"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

CREATE INDEX IF NOT EXISTS "idx_screens_group_id" ON "screens"("group_id");

-- Existing screens keep their current order: startup first, then creation time.
WITH ranked AS (
  SELECT id, row_number() OVER (PARTITION BY project_id ORDER BY is_startup DESC, created_at ASC) AS rn
  FROM screens
)
UPDATE screens s SET sort_order = ranked.rn FROM ranked WHERE s.id = ranked.id;

COMMIT;
