BEGIN;

-- Connections (datasources) become global: they no longer belong to a project
-- through a gateway. Tags are owned by a project and reference a connection.
-- Deleting a connection cascades to its tags and their widget bindings.

-- 1. Tags get an owning project. Backfill from the connection's former gateway.
ALTER TABLE "tags" ADD COLUMN "project_id" UUID;

UPDATE "tags" t
SET "project_id" = g."project_id"
FROM "datasources" d
JOIN "gateways" g ON g."id" = d."gateway_id"
WHERE d."id" = t."datasource_id";

-- 2. Tags were shared by every linked project. Give each other project that
--    binds a tag its own copy, and repoint that project's bindings to the copy.
ALTER TABLE "tags" DROP CONSTRAINT IF EXISTS "uq_tags_datasource_external_id";
DROP INDEX IF EXISTS "uq_tags_datasource_external_id";

CREATE TEMP TABLE "tag_project_copies" AS
SELECT DISTINCT t."id" AS "old_id", s."project_id", gen_random_uuid() AS "new_id"
FROM "widget_bindings" wb
JOIN "tags" t ON t."id" = wb."tag_id"
JOIN "widgets" w ON w."id" = wb."widget_id"
JOIN "screens" s ON s."id" = w."screen_id"
WHERE s."project_id" IS DISTINCT FROM t."project_id";

INSERT INTO "tags" (
  "id", "project_id", "datasource_id", "external_id", "name", "address",
  "data_type", "access", "unit", "config", "created_at", "updated_at"
)
SELECT c."new_id", c."project_id", t."datasource_id", t."external_id", t."name",
       t."address", t."data_type", t."access", t."unit", t."config",
       t."created_at", CURRENT_TIMESTAMP
FROM "tag_project_copies" c
JOIN "tags" t ON t."id" = c."old_id";

UPDATE "widget_bindings" wb
SET "tag_id" = c."new_id"
FROM "tag_project_copies" c, "widgets" w, "screens" s
WHERE wb."tag_id" = c."old_id"
  AND w."id" = wb."widget_id"
  AND s."id" = w."screen_id"
  AND s."project_id" = c."project_id";

DROP TABLE "tag_project_copies";

-- Tags whose connection had no resolvable project cannot be owned; drop them.
DELETE FROM "tags" WHERE "project_id" IS NULL;

ALTER TABLE "tags" ALTER COLUMN "project_id" SET NOT NULL;
ALTER TABLE "tags" ADD CONSTRAINT "tags_project_id_fkey"
  FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
CREATE INDEX "idx_tags_project_id" ON "tags"("project_id");
CREATE UNIQUE INDEX "uq_tags_project_datasource_external_id"
  ON "tags"("project_id", "datasource_id", "external_id");

-- 3. Detach connections from gateways, then drop gateways and project links.
ALTER TABLE "datasources" DROP CONSTRAINT IF EXISTS "datasources_gateway_id_fkey";
ALTER TABLE "datasources" DROP CONSTRAINT IF EXISTS "uq_datasources_gateway_external_id";
DROP INDEX IF EXISTS "uq_datasources_gateway_external_id";
DROP INDEX IF EXISTS "idx_datasources_gateway_id";
ALTER TABLE "datasources" DROP COLUMN "gateway_id";

DROP TABLE IF EXISTS "project_datasources";
DROP TABLE IF EXISTS "gateways";

-- 4. System permission for managing global connections.
INSERT INTO "permissions" ("code", "name", "description", "group", "is_system")
VALUES ('connections.manage', 'Quản lý kết nối', 'Tạo, sửa và xoá kết nối dùng chung (OPC UA...)', 'Kết nối', true)
ON CONFLICT ("code") DO UPDATE SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description",
  "group" = EXCLUDED."group",
  "is_system" = true,
  "updated_at" = CURRENT_TIMESTAMP;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" = 'connections.manage'
WHERE r."code" = 'ADMIN'
ON CONFLICT DO NOTHING;

COMMIT;
