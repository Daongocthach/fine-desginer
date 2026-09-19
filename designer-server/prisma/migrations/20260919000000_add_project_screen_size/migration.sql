ALTER TABLE "projects"
ADD COLUMN "screen_width" INTEGER NOT NULL DEFAULT 1920,
ADD COLUMN "screen_height" INTEGER NOT NULL DEFAULT 1080;

WITH "project_sizes" AS (
  SELECT DISTINCT ON (screen."project_id")
    screen."project_id",
    screen."width",
    screen."height"
  FROM "screens" AS screen
  ORDER BY screen."project_id", screen."is_startup" DESC, screen."created_at" ASC
)
UPDATE "projects" AS project
SET
  "screen_width" = project_sizes."width",
  "screen_height" = project_sizes."height"
FROM "project_sizes"
WHERE project_sizes."project_id" = project."id";

UPDATE "screens" AS screen
SET
  "width" = project."screen_width",
  "height" = project."screen_height"
FROM "projects" AS project
WHERE screen."project_id" = project."id";

ALTER TABLE "projects"
ADD CONSTRAINT "projects_screen_width_check" CHECK ("screen_width" BETWEEN 1 AND 16384),
ADD CONSTRAINT "projects_screen_height_check" CHECK ("screen_height" BETWEEN 1 AND 16384);
