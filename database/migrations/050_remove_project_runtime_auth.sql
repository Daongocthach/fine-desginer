-- Product decision 2026-11-05: published runtime has no account/role/token model.
-- Designer Users, AccessRole, RolePermission and SQLite user data are untouched.
ALTER TABLE "projects"
  DROP COLUMN "runtime_auth_mode",
  DROP COLUMN "runtime_login_screen_id",
  DROP COLUMN "runtime_allow_register",
  DROP COLUMN "runtime_require_approval",
  DROP COLUMN "runtime_default_role_id",
  DROP COLUMN "runtime_access_token_ttl_minutes",
  DROP COLUMN "runtime_refresh_token_ttl_days";
DROP TABLE "project_runtime_roles";
