-- Runtime-equivalent migration: designer-server/prisma/migrations/20261012000000_project_scoped_datasources
BEGIN;
-- Connections (datasources) become project-scoped: every connection belongs to
-- exactly one project and only that project's tags may use it.
--
-- Existing shared connections are migrated without deleting anything:
--   * the original row stays with the earliest-created project that has tags on it;
--   * every other project using it gets its own copy (new id) and its tags are
--     repointed to the copy; TAG_TABLE filters (`tagDatasourceId`) in that
--     project's drafts (widgets, screen config, screen documents) are rewritten;
--   * immutable data (publication snapshots, published/draft component versions)
--     keeps the old id, resolved per project through `datasource_legacy_ids`;
--   * connections without tags go to the earliest-created project (a placeholder
--     project is created if connections exist but no project does).
-- The whole migration is one DO block, hence atomic, and a re-run is a no-op.
DO $$
DECLARE
  v_owner UUID;
  v_project UUID;
  v_copies INTEGER;
  v_aliases INTEGER;
BEGIN
  -- 0. Already applied?
  IF EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'datasources'
         AND column_name = 'project_id' AND is_nullable = 'NO')
     AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tags_project_id_datasource_id_fkey')
     AND to_regclass('datasource_legacy_ids') IS NOT NULL THEN
    RAISE NOTICE '028 already applied';
    RETURN;
  END IF;

  -- 1. Owner column (nullable until backfilled).
  ALTER TABLE "datasources" ADD COLUMN IF NOT EXISTS "project_id" UUID;

  -- 2. Connections exist but no project can own them: create a placeholder project.
  IF EXISTS (SELECT 1 FROM "datasources" WHERE "project_id" IS NULL)
     AND NOT EXISTS (SELECT 1 FROM "projects") THEN
    SELECT "id" INTO v_owner FROM "users"
    ORDER BY ("role" = 'ADMIN') DESC, "created_at", "id" LIMIT 1;
    IF v_owner IS NULL THEN
      RAISE EXCEPTION 'Migration 028: connections exist but no user can own a project for them. Create a user, then re-run.';
    END IF;
    INSERT INTO "projects" ("name", "description", "owner_id")
    VALUES ('Kết nối đã chuyển đổi',
            'Tạo bởi migration 028 để giữ các kết nối dùng chung khi chưa có project nào.',
            v_owner)
    RETURNING "id" INTO v_project;
    INSERT INTO "project_members" ("project_id", "user_id", "permission")
    VALUES (v_project, v_owner, 'ADMIN');
    INSERT INTO "project_languages" ("project_id", "locale", "display_name", "is_default")
    VALUES (v_project, 'vi', 'Tiếng Việt', true),
           (v_project, 'en', 'English', false),
           (v_project, 'zh-TW', '繁體中文', false),
           (v_project, 'zh-CN', '简体中文', false);
    INSERT INTO "project_runtime_roles" ("project_id", "code", "name", "can_write", "sort_order")
    VALUES (v_project, 'VIEWER', 'Viewer', false, 10),
           (v_project, 'OPERATOR', 'Operator', true, 20),
           (v_project, 'SUPERVISOR', 'Supervisor', true, 30);
  END IF;

  -- 3. Which projects use each unowned connection (through their tags).
  CREATE TEMP TABLE "m028_usage" ON COMMIT DROP AS
  SELECT u."datasource_id", u."project_id",
         row_number() OVER (PARTITION BY u."datasource_id" ORDER BY p."created_at", p."id") AS "rn"
  FROM (SELECT DISTINCT "datasource_id", "project_id" FROM "tags") u
  JOIN "projects" p ON p."id" = u."project_id"
  JOIN "datasources" d ON d."id" = u."datasource_id"
  WHERE d."project_id" IS NULL;

  -- 4. The original row goes to the earliest-created using project.
  UPDATE "datasources" d SET "project_id" = u."project_id"
  FROM "m028_usage" u
  WHERE u."datasource_id" = d."id" AND u."rn" = 1;

  -- 5. Every other using project gets its own copy.
  CREATE TEMP TABLE "m028_copies" ON COMMIT DROP AS
  SELECT "datasource_id" AS "old_id", "project_id", gen_random_uuid() AS "new_id"
  FROM "m028_usage" WHERE "rn" > 1;
  INSERT INTO "datasources" ("id", "project_id", "external_id", "name", "type", "status", "config", "created_at", "updated_at")
  SELECT c."new_id", c."project_id", d."external_id", d."name", d."type", d."status", d."config", d."created_at", CURRENT_TIMESTAMP
  FROM "m028_copies" c JOIN "datasources" d ON d."id" = c."old_id";
  SELECT count(*) INTO v_copies FROM "m028_copies";

  -- 6. Repoint that project's tags (bindings reference tag ids, which do not change).
  UPDATE "tags" t SET "datasource_id" = c."new_id"
  FROM "m028_copies" c
  WHERE t."datasource_id" = c."old_id" AND t."project_id" = c."project_id";

  -- 6b. Rewrite connection ids in that project's mutable drafts.
  UPDATE "widgets" w
  SET "config" = jsonb_set(w."config", '{tagDatasourceId}', to_jsonb(c."new_id"::text))
  FROM "screens" s, "m028_copies" c
  WHERE w."screen_id" = s."id" AND s."project_id" = c."project_id"
    AND w."config"->>'tagDatasourceId' = c."old_id"::text;
  UPDATE "screens" s
  SET "config" = replace(s."config"::text, c."old_id"::text, c."new_id"::text)::jsonb
  FROM "m028_copies" c
  WHERE s."project_id" = c."project_id"
    AND s."config"::text LIKE '%' || c."old_id"::text || '%';
  UPDATE "screen_documents" sd
  SET "document" = replace(sd."document"::text, c."old_id"::text, c."new_id"::text)::jsonb
  FROM "screens" s, "m028_copies" c
  WHERE sd."screen_id" = s."id" AND s."project_id" = c."project_id"
    AND sd."document"::text LIKE '%' || c."old_id"::text || '%';

  -- 7. Connections without tags go to the earliest-created project.
  UPDATE "datasources"
  SET "project_id" = (SELECT "id" FROM "projects" ORDER BY "created_at", "id" LIMIT 1)
  WHERE "project_id" IS NULL;

  -- 8. Assertions.
  IF EXISTS (SELECT 1 FROM "datasources" WHERE "project_id" IS NULL) THEN
    RAISE EXCEPTION 'Migration 028: a connection has no owning project';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "tags" t JOIN "datasources" d ON d."id" = t."datasource_id"
    WHERE t."project_id" <> d."project_id") THEN
    RAISE EXCEPTION 'Migration 028: a tag uses a connection of another project';
  END IF;

  -- 9. Constraints and indexes.
  ALTER TABLE "datasources" ALTER COLUMN "project_id" SET NOT NULL;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'datasources_project_id_fkey') THEN
    ALTER TABLE "datasources" ADD CONSTRAINT "datasources_project_id_fkey"
      FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
  CREATE UNIQUE INDEX IF NOT EXISTS "uq_datasources_project_id_id" ON "datasources"("project_id", "id");
  CREATE INDEX IF NOT EXISTS "idx_datasources_project_name" ON "datasources"("project_id", "name", "id");
  DROP INDEX IF EXISTS "idx_datasources_name";

  ALTER TABLE "tags" DROP CONSTRAINT IF EXISTS "tags_datasource_id_fkey";
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tags_project_id_datasource_id_fkey') THEN
    ALTER TABLE "tags" ADD CONSTRAINT "tags_project_id_datasource_id_fkey"
      FOREIGN KEY ("project_id", "datasource_id") REFERENCES "datasources"("project_id", "id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;

  CREATE TABLE IF NOT EXISTS "datasource_legacy_ids" (
    "project_id" UUID NOT NULL,
    "legacy_id" UUID NOT NULL,
    "datasource_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "datasource_legacy_ids_pkey" PRIMARY KEY ("project_id", "legacy_id")
  );
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'datasource_legacy_ids_datasource_fkey') THEN
    ALTER TABLE "datasource_legacy_ids" ADD CONSTRAINT "datasource_legacy_ids_datasource_fkey"
      FOREIGN KEY ("project_id", "datasource_id") REFERENCES "datasources"("project_id", "id")
      ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
  CREATE INDEX IF NOT EXISTS "idx_datasource_legacy_ids_datasource"
    ON "datasource_legacy_ids"("project_id", "datasource_id");

  -- 10. Aliases: old shared id -> the project's copy (for immutable references).
  INSERT INTO "datasource_legacy_ids" ("project_id", "legacy_id", "datasource_id")
  SELECT "project_id", "old_id", "new_id" FROM "m028_copies"
  ON CONFLICT ("project_id", "legacy_id") DO NOTHING;
  GET DIAGNOSTICS v_aliases = ROW_COUNT;
  IF v_aliases <> v_copies THEN
    RAISE EXCEPTION 'Migration 028: expected % aliases, inserted %', v_copies, v_aliases;
  END IF;

  -- 11. The system permission no longer applies (kept, not deleted).
  UPDATE "permissions"
  SET "description" = 'Không còn dùng: kết nối thuộc từng project và được quản lý theo quyền project (migration 028).',
      "updated_at" = CURRENT_TIMESTAMP
  WHERE "code" = 'connections.manage';
END
$$;
COMMIT;
