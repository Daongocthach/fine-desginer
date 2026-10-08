-- 031_add_project_member_manage_flag.sql: Lets a non-ADMIN project member add other members
-- (with a permission no higher than their own).
BEGIN;
ALTER TABLE project_members ADD COLUMN IF NOT EXISTS can_manage_members BOOLEAN NOT NULL DEFAULT false;
COMMIT;
