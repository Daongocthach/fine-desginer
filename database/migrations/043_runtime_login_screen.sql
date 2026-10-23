-- Same as designer-server/prisma/migrations/20261027000000_runtime_login_screen/migration.sql.
-- The runtime has no built-in sign-in page any more: the project designs its
-- own sign-in screen (inputs and buttons with sign-in actions) and viewers who
-- may not open a screen are sent to it. Anyone may open the runtime and sees
-- the screens open to every role, so runtime_auth_mode is no longer used
-- (kept for rollback).
ALTER TABLE "projects" ADD COLUMN "runtime_login_screen_id" UUID;
ALTER TABLE "projects" ADD CONSTRAINT "projects_runtime_login_screen_id_fkey"
    FOREIGN KEY ("runtime_login_screen_id") REFERENCES "screens"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
