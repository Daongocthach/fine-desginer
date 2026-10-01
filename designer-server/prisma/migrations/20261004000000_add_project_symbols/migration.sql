-- Reusable designer components (symbols) of a project.
CREATE TABLE "project_symbols" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "category" VARCHAR(100),
    "description" TEXT,
    "definition" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_symbols_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "project_symbols_project_id_name_key" ON "project_symbols"("project_id", "name");

ALTER TABLE "project_symbols" ADD CONSTRAINT "project_symbols_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;
