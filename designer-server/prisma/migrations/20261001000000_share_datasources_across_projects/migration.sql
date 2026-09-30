CREATE TABLE "project_datasources" (
    "project_id" UUID NOT NULL,
    "datasource_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "project_datasources_pkey" PRIMARY KEY ("project_id", "datasource_id")
);

CREATE INDEX "idx_project_datasources_datasource_id" ON "project_datasources"("datasource_id");
ALTER TABLE "project_datasources" ADD CONSTRAINT "project_datasources_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "project_datasources" ADD CONSTRAINT "project_datasources_datasource_id_fkey" FOREIGN KEY ("datasource_id") REFERENCES "datasources"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

INSERT INTO "project_datasources" ("project_id", "datasource_id")
SELECT g."project_id", d."id" FROM "datasources" d JOIN "gateways" g ON g."id" = d."gateway_id"
ON CONFLICT DO NOTHING;
