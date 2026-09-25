BEGIN;

ALTER TABLE "screens"
  ADD COLUMN "design_version" INTEGER NOT NULL DEFAULT 1,
  ADD CONSTRAINT "chk_screens_design_version" CHECK ("design_version" > 0);

COMMIT;
