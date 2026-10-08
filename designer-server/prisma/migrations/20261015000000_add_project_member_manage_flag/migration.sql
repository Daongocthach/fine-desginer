-- Lets a non-ADMIN project member add other members.
ALTER TABLE "project_members" ADD COLUMN "can_manage_members" BOOLEAN NOT NULL DEFAULT false;
