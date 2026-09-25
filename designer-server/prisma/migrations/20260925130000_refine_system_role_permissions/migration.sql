BEGIN;

INSERT INTO "permissions" ("code", "name", "description", "group", "is_system")
VALUES ('designer.access', 'Truy cập Designer', 'Mở Designer và Preview cho các project được phân quyền', 'Designer', true)
ON CONFLICT ("code") DO UPDATE SET
  "name" = EXCLUDED."name",
  "description" = EXCLUDED."description",
  "group" = EXCLUDED."group",
  "is_system" = true,
  "updated_at" = CURRENT_TIMESTAMP;

DELETE FROM "role_permissions" rp
USING "roles" r, "permissions" p
WHERE rp."role_id" = r."id"
  AND rp."permission_id" = p."id"
  AND r."code" = 'ENGINEER'
  AND p."code" = 'widgets.manage_catalog';

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
JOIN "permissions" p ON p."code" IN ('projects.create', 'designer.access')
WHERE r."code" = 'ENGINEER'
ON CONFLICT DO NOTHING;

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r."id", p."id"
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."code" = 'ADMIN'
ON CONFLICT DO NOTHING;

COMMIT;
