CREATE SCHEMA IF NOT EXISTS "public";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE TYPE "Role" AS ENUM ('ADMIN', 'ENGINEER', 'OPERATOR', 'VIEWER');

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "username" VARCHAR(100) NOT NULL,
  "email" VARCHAR(255) NOT NULL, "password_hash" TEXT NOT NULL,
  "display_name" VARCHAR(150), "role" "Role" NOT NULL DEFAULT 'VIEWER',
  "status" VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "projects" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "name" VARCHAR(200) NOT NULL,
  "description" TEXT, "owner_id" UUID NOT NULL,
  "status" VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "project_members" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "project_id" UUID NOT NULL,
  "user_id" UUID NOT NULL, "permission" VARCHAR(50) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "project_members_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "gateways" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "project_id" UUID NOT NULL,
  "name" VARCHAR(200) NOT NULL, "base_url" TEXT NOT NULL, "description" TEXT,
  "status" VARCHAR(50) NOT NULL DEFAULT 'OFFLINE', "config" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gateways_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "datasources" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "gateway_id" UUID NOT NULL,
  "external_id" VARCHAR(255) NOT NULL, "name" VARCHAR(200) NOT NULL,
  "type" VARCHAR(50) NOT NULL, "status" VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
  "config" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "datasources_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "tags" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "datasource_id" UUID NOT NULL,
  "external_id" VARCHAR(255) NOT NULL, "name" VARCHAR(200) NOT NULL,
  "address" VARCHAR(255) NOT NULL, "data_type" VARCHAR(50) NOT NULL,
  "access" VARCHAR(50) NOT NULL DEFAULT 'READ', "unit" VARCHAR(50),
  "config" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "screens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "project_id" UUID NOT NULL,
  "name" VARCHAR(200) NOT NULL, "description" TEXT,
  "type" VARCHAR(50) NOT NULL DEFAULT 'PAGE', "width" INTEGER NOT NULL DEFAULT 1920,
  "height" INTEGER NOT NULL DEFAULT 1080, "is_startup" BOOLEAN NOT NULL DEFAULT false,
  "background" VARCHAR(100), "config" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "screens_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "widgets" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "screen_id" UUID NOT NULL,
  "type" VARCHAR(100) NOT NULL, "name" VARCHAR(200) NOT NULL,
  "x" DOUBLE PRECISION NOT NULL DEFAULT 0, "y" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "width" DOUBLE PRECISION NOT NULL DEFAULT 100, "height" DOUBLE PRECISION NOT NULL DEFAULT 100,
  "z_index" INTEGER NOT NULL DEFAULT 0, "config" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "widgets_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "widget_bindings" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "widget_id" UUID NOT NULL,
  "tag_id" UUID NOT NULL, "property" VARCHAR(100) NOT NULL,
  "binding_type" VARCHAR(50) NOT NULL DEFAULT 'READ', "config" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "widget_bindings_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "widget_actions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(), "widget_id" UUID NOT NULL,
  "event" VARCHAR(50) NOT NULL, "action_type" VARCHAR(100) NOT NULL,
  "target" VARCHAR(255), "config" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "widget_actions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_username_key" ON "users"("username");
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "idx_projects_name" ON "projects"("name");
CREATE INDEX "idx_projects_owner_id" ON "projects"("owner_id");
CREATE INDEX "idx_project_members_project_id" ON "project_members"("project_id");
CREATE INDEX "idx_project_members_user_id" ON "project_members"("user_id");
CREATE UNIQUE INDEX "uq_project_members_project_user" ON "project_members"("project_id", "user_id");
CREATE INDEX "idx_gateways_name" ON "gateways"("name");
CREATE INDEX "idx_gateways_project_id" ON "gateways"("project_id");
CREATE INDEX "idx_datasources_external_id" ON "datasources"("external_id");
CREATE INDEX "idx_datasources_gateway_id" ON "datasources"("gateway_id");
CREATE INDEX "idx_datasources_name" ON "datasources"("name");
CREATE UNIQUE INDEX "uq_datasources_gateway_external_id" ON "datasources"("gateway_id", "external_id");
CREATE INDEX "idx_tags_address" ON "tags"("address");
CREATE INDEX "idx_tags_config_gin" ON "tags" USING GIN ("config");
CREATE INDEX "idx_tags_datasource_id" ON "tags"("datasource_id");
CREATE INDEX "idx_tags_external_id" ON "tags"("external_id");
CREATE INDEX "idx_tags_name" ON "tags"("name");
CREATE UNIQUE INDEX "uq_tags_datasource_external_id" ON "tags"("datasource_id", "external_id");
CREATE INDEX "idx_screens_name" ON "screens"("name");
CREATE INDEX "idx_screens_project_id" ON "screens"("project_id");
CREATE INDEX "idx_widgets_config_gin" ON "widgets" USING GIN ("config");
CREATE INDEX "idx_widgets_name" ON "widgets"("name");
CREATE INDEX "idx_widgets_screen_id" ON "widgets"("screen_id");
CREATE INDEX "idx_widget_bindings_tag_id" ON "widget_bindings"("tag_id");
CREATE INDEX "idx_widget_bindings_widget_id" ON "widget_bindings"("widget_id");
CREATE UNIQUE INDEX "uq_widget_bindings_widget_prop" ON "widget_bindings"("widget_id", "property");
CREATE INDEX "idx_widget_actions_widget_id" ON "widget_actions"("widget_id");

ALTER TABLE "projects" ADD CONSTRAINT "projects_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "gateways" ADD CONSTRAINT "gateways_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "datasources" ADD CONSTRAINT "datasources_gateway_id_fkey" FOREIGN KEY ("gateway_id") REFERENCES "gateways"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "tags" ADD CONSTRAINT "tags_datasource_id_fkey" FOREIGN KEY ("datasource_id") REFERENCES "datasources"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "screens" ADD CONSTRAINT "screens_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "widgets" ADD CONSTRAINT "widgets_screen_id_fkey" FOREIGN KEY ("screen_id") REFERENCES "screens"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "widget_bindings" ADD CONSTRAINT "widget_bindings_widget_id_fkey" FOREIGN KEY ("widget_id") REFERENCES "widgets"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "widget_bindings" ADD CONSTRAINT "widget_bindings_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "widget_actions" ADD CONSTRAINT "widget_actions_widget_id_fkey" FOREIGN KEY ("widget_id") REFERENCES "widgets"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "project_members" ADD CONSTRAINT "project_members_permission_check" CHECK ("permission" IN ('VIEW', 'EDIT', 'ADMIN'));
ALTER TABLE "tags" ADD CONSTRAINT "tags_access_check" CHECK ("access" IN ('READ', 'WRITE', 'READ_WRITE'));
ALTER TABLE "screens" ADD CONSTRAINT "screens_type_check" CHECK ("type" IN ('PAGE', 'POPUP'));
CREATE UNIQUE INDEX "idx_screens_project_startup" ON "screens"("project_id") WHERE "is_startup" = true;

CREATE TRIGGER "trg_users_updated_at" BEFORE UPDATE ON "users" FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER "trg_projects_updated_at" BEFORE UPDATE ON "projects" FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER "trg_gateways_updated_at" BEFORE UPDATE ON "gateways" FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER "trg_datasources_updated_at" BEFORE UPDATE ON "datasources" FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER "trg_tags_updated_at" BEFORE UPDATE ON "tags" FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER "trg_screens_updated_at" BEFORE UPDATE ON "screens" FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER "trg_widgets_updated_at" BEFORE UPDATE ON "widgets" FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER "trg_widget_bindings_updated_at" BEFORE UPDATE ON "widget_bindings" FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER "trg_widget_actions_updated_at" BEFORE UPDATE ON "widget_actions" FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
