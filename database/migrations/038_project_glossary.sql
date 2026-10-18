-- Project glossary: shared terms referenced from widget texts as {t.key}.
-- Same as designer-server/prisma/migrations/20261022000000_project_glossary.
CREATE TABLE IF NOT EXISTS "project_glossary_terms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "texts" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "project_glossary_terms_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_project_glossary_terms_project_key" ON "project_glossary_terms"("project_id", "key");
ALTER TABLE "project_glossary_terms" ADD CONSTRAINT "project_glossary_terms_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
