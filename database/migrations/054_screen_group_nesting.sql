BEGIN;

-- Nested screen groups: a group may sit inside another group of the same project.
-- Deleting a parent group keeps its child groups (they move up to the parent's parent).
ALTER TABLE "screen_groups" ADD COLUMN IF NOT EXISTS "parent_id" UUID;

ALTER TABLE "screen_groups" DROP CONSTRAINT IF EXISTS "screen_groups_parent_id_fkey";
ALTER TABLE "screen_groups" ADD CONSTRAINT "screen_groups_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "screen_groups"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

CREATE INDEX IF NOT EXISTS "idx_screen_groups_parent_id" ON "screen_groups"("parent_id");

COMMIT;
