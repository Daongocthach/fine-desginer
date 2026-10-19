-- Same as designer-server/prisma/migrations/20261023000000_project_glossary_sort_order.
-- Position of glossary terms in the table (drag and drop order).
ALTER TABLE "project_glossary_terms" ADD COLUMN IF NOT EXISTS "sort_order" INTEGER NOT NULL DEFAULT 0;
-- Existing terms keep their previous (alphabetical) order.
UPDATE "project_glossary_terms" t SET "sort_order" = o.position
FROM (SELECT "id", ROW_NUMBER() OVER (PARTITION BY "project_id" ORDER BY "key") - 1 AS position FROM "project_glossary_terms") o
WHERE t."id" = o."id";
