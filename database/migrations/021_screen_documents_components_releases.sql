-- Runtime-equivalent migration: designer-server/prisma/migrations/20261005000000_screen_documents_components_releases
BEGIN;
-- ScreenDocument drafts, versioned component library, project assets and
-- release activation (rollback). Additive only: no existing table or row is
-- removed or rewritten. Legacy widget rows stay untouched until a screen's
-- document is first saved; documents are converted lazily (or with
-- `pnpm hmi:convert --apply`).

-- 1. Draft documents -------------------------------------------------------
CREATE TABLE "screen_documents" (
  "screen_id" UUID PRIMARY KEY REFERENCES "screens"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  "schema_version" INTEGER NOT NULL DEFAULT 1,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "document" JSONB NOT NULL,
  "updated_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ck_screen_documents_revision" CHECK ("revision" >= 1)
);

-- 2. Component library -----------------------------------------------------
CREATE TABLE "component_definitions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  "key" VARCHAR(128) NOT NULL,
  "kind" VARCHAR(20) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "category" VARCHAR(50) NOT NULL DEFAULT 'custom',
  "description" TEXT,
  "archived" BOOLEAN NOT NULL DEFAULT false,
  "origin" VARCHAR(20) NOT NULL DEFAULT 'USER',
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ck_component_definitions_kind" CHECK ("kind" IN ('template', 'composite'))
);
CREATE UNIQUE INDEX "uq_component_definitions_project_key" ON "component_definitions"("project_id", "key");
CREATE INDEX "idx_component_definitions_project" ON "component_definitions"("project_id", "archived");

CREATE TABLE "component_versions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "definition_id" UUID NOT NULL REFERENCES "component_definitions"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  "version" INTEGER NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  "source" JSONB NOT NULL,
  "checksum" VARCHAR(64) NOT NULL,
  "created_by" UUID,
  "published_at" TIMESTAMPTZ(6),
  "published_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ck_component_versions_status" CHECK ("status" IN ('DRAFT', 'PUBLISHED')),
  CONSTRAINT "ck_component_versions_version" CHECK ("version" >= 1)
);
CREATE UNIQUE INDEX "uq_component_versions_definition_version" ON "component_versions"("definition_id", "version");
CREATE INDEX "idx_component_versions_definition_status" ON "component_versions"("definition_id", "status");
-- At most one draft per definition.
CREATE UNIQUE INDEX "uq_component_versions_one_draft" ON "component_versions"("definition_id") WHERE "status" = 'DRAFT';

-- Published versions are immutable: only DRAFT -> PUBLISHED transitions may
-- change a row, and published rows cannot be deleted directly (only through
-- the cascade of their definition/project).
CREATE OR REPLACE FUNCTION "component_versions_immutable"() RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."status" = 'PUBLISHED' THEN
    RAISE EXCEPTION 'Published component versions are immutable' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' AND OLD."status" = 'PUBLISHED' AND pg_trigger_depth() = 1 THEN
    RAISE EXCEPTION 'Published component versions cannot be deleted' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "trg_component_versions_immutable"
BEFORE UPDATE OR DELETE ON "component_versions"
FOR EACH ROW EXECUTE FUNCTION "component_versions_immutable"();

-- 3. Assets -----------------------------------------------------------------
CREATE TABLE "project_assets" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  "name" VARCHAR(200) NOT NULL,
  "kind" VARCHAR(20) NOT NULL DEFAULT 'IMAGE',
  "url" VARCHAR(2048) NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "size" INTEGER NOT NULL,
  "width" INTEGER,
  "height" INTEGER,
  "created_by" UUID,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "idx_project_assets_project_created" ON "project_assets"("project_id", "created_at");

-- 4. Releases ---------------------------------------------------------------
ALTER TABLE "project_publications" ADD COLUMN "format" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "project_publications" ADD COLUMN "note" VARCHAR(500);
ALTER TABLE "project_publications" ADD COLUMN "created_by" UUID;
ALTER TABLE "projects" ADD COLUMN "active_publication_id" UUID
  REFERENCES "project_publications"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- 5. Projection marker types --------------------------------------------------
-- The widgets table becomes a derived index of documents (localization and
-- code-usage queries). Nodes without a legacy type use these inactive types,
-- which never appear in the catalog.
INSERT INTO "widget_definitions" ("type", "name", "category", "description", "is_active", "sort_order")
VALUES
  ('HMI_COMPONENT', 'Component instance', 'system', 'Projection of a ScreenDocument component node', false, 10000),
  ('HMI_CONTAINER', 'Container', 'system', 'Projection of a ScreenDocument container node', false, 10001)
ON CONFLICT ("type") DO NOTHING;

-- 6. Permissions --------------------------------------------------------------
INSERT INTO "permissions" ("code", "name", "description", "group", "is_system")
VALUES
  ('components.manage', 'Quản lý component dự án', 'Tạo và sửa bản nháp component HTML/CSS/SVG trong thư viện dự án', 'Designer', true),
  ('components.publish', 'Phát hành component', 'Phát hành version bất biến của component trong thư viện dự án', 'Designer', true)
ON CONFLICT ("code") DO UPDATE SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description",
  "group" = EXCLUDED."group",
  "is_system" = true,
  "updated_at" = CURRENT_TIMESTAMP;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" IN ('components.manage', 'components.publish')
WHERE r."code" IN ('ADMIN', 'ENGINEER')
ON CONFLICT DO NOTHING;
COMMIT;
