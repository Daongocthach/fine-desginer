CREATE TABLE "project_publications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "project_id" UUID NOT NULL,
  "sequence" INTEGER NOT NULL,
  "version" VARCHAR(50) NOT NULL,
  "snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_publications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "project_publications_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX "uq_project_publications_project_sequence"
  ON "project_publications"("project_id", "sequence");
CREATE UNIQUE INDEX "uq_project_publications_project_version"
  ON "project_publications"("project_id", "version");
CREATE INDEX "idx_project_publications_project_created"
  ON "project_publications"("project_id", "created_at");

DROP TRIGGER IF EXISTS "screens_invalidate_publication" ON "screens";
DROP TRIGGER IF EXISTS "widgets_invalidate_publication" ON "widgets";
DROP TRIGGER IF EXISTS "widget_bindings_invalidate_publication" ON "widget_bindings";
DROP TRIGGER IF EXISTS "widget_actions_invalidate_publication" ON "widget_actions";
DROP TRIGGER IF EXISTS "project_code_assets_invalidate_publication" ON "project_code_assets";
DROP TRIGGER IF EXISTS "project_languages_invalidate_publication" ON "project_languages";
DROP TRIGGER IF EXISTS "widget_translations_invalidate_publication" ON "widget_translations";
DROP FUNCTION IF EXISTS "invalidate_project_publication"();

-- Legacy `published_at` rows have no immutable snapshot and must be published once again.
UPDATE "projects" SET "published_at" = NULL WHERE "published_at" IS NOT NULL;
