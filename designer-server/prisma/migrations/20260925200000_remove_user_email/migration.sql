-- Remove email identity after all account flows moved to username.
ALTER TABLE "users" DROP COLUMN IF EXISTS "email";
