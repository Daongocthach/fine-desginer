-- Run this once only when baselining a database created by the original
-- database/migrations/001_initial_schema.sql file.
DO $$
BEGIN
  CREATE TYPE "Role" AS ENUM ('ADMIN', 'ENGINEER', 'OPERATOR', 'VIEWER');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "role" "Role" NOT NULL DEFAULT 'VIEWER';
ALTER TABLE "gateways" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "screens" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "tags" ALTER COLUMN "access" SET DEFAULT 'READ';
UPDATE "users" SET "role" = 'ADMIN' WHERE "email" = 'admin@finepro.com';
