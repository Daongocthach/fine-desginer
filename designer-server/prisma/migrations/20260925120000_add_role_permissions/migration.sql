BEGIN;

ALTER TABLE "users"
  ALTER COLUMN "role" DROP DEFAULT,
  ALTER COLUMN "role" TYPE VARCHAR(50) USING "role"::text;

CREATE TABLE "roles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(50) NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "description" TEXT,
  "is_system" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "roles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "roles_code_key" UNIQUE ("code")
);

CREATE TABLE "permissions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(100) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "description" TEXT,
  "group" VARCHAR(100) NOT NULL DEFAULT 'General',
  "is_system" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "permissions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "permissions_code_key" UNIQUE ("code")
);

CREATE TABLE "role_permissions" (
  "role_id" UUID NOT NULL,
  "permission_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id", "permission_id"),
  CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE,
  CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE
);
CREATE INDEX "idx_role_permissions_permission_id" ON "role_permissions"("permission_id");

INSERT INTO "roles" ("code", "name", "description", "is_system") VALUES
  ('ADMIN', 'Administrator', 'Toàn quyền quản trị hệ thống', true),
  ('ENGINEER', 'Engineer', 'Thiết kế và cấu hình dự án', true),
  ('OPERATOR', 'Operator', 'Vận hành hệ thống', true),
  ('VIEWER', 'Viewer', 'Chỉ xem dữ liệu được cấp', true);

INSERT INTO "permissions" ("code", "name", "description", "group", "is_system") VALUES
  ('roles.manage', 'Quản lý role và permission', 'Tạo role, permission và phân quyền', 'Administration', true),
  ('users.manage', 'Quản lý người dùng', 'Tạo, cập nhật và xóa người dùng', 'Administration', true),
  ('projects.create', 'Tạo dự án', 'Cho phép tạo dự án mới', 'Projects', true),
  ('widgets.manage_catalog', 'Quản lý thư viện widget', 'Tạo và chỉnh sửa định nghĩa widget', 'Designer', true);

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r CROSS JOIN "permissions" p WHERE r."code" = 'ADMIN';
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id" FROM "roles" r JOIN "permissions" p ON p."code" IN ('projects.create', 'widgets.manage_catalog') WHERE r."code" = 'ENGINEER';

ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'VIEWER';
ALTER TABLE "users" ADD CONSTRAINT "users_role_fkey" FOREIGN KEY ("role") REFERENCES "roles"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
