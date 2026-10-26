-- Same as designer-server/prisma/migrations/20261028000000_internal_variable_values/migration.sql.
-- Current values of internal variables (tags of an INTERNAL datasource),
-- previously kept only in Redis. One row per variable that has been written;
-- a variable without a row reads as null. Rows go with their tag.
CREATE TABLE "internal_variable_values" (
    "tag_id" UUID NOT NULL,
    "datasource_id" UUID NOT NULL,
    "value" JSONB,
    "quality" VARCHAR(50) NOT NULL,
    "value_timestamp" TIMESTAMPTZ(3) NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "internal_variable_values_pkey" PRIMARY KEY ("tag_id"),
    CONSTRAINT "internal_variable_values_tag_id_fkey" FOREIGN KEY ("tag_id")
        REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);
CREATE INDEX "idx_internal_variable_values_datasource_id" ON "internal_variable_values"("datasource_id");
