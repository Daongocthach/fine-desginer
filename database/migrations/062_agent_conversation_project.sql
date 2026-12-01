-- Runtime-equivalent migration: designer-server/prisma/migrations/20261201000000_agent_conversation_project
-- Designer assistant chats belong to a project instead of one screen: a
-- conversation follows its user across the screens of the project. Each
-- message remembers the screen it was sent from (its proposal applies there).
ALTER TABLE "agent_messages" ADD COLUMN IF NOT EXISTS "screen_id" UUID;
ALTER TABLE "agent_conversations" ADD COLUMN IF NOT EXISTS "project_id" UUID;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'agent_conversations' AND column_name = 'screen_id'
  ) THEN
    UPDATE "agent_messages" m
      SET "screen_id" = c."screen_id"
      FROM "agent_conversations" c
      WHERE m."conversation_id" = c."id" AND m."screen_id" IS NULL;
    UPDATE "agent_conversations" c
      SET "project_id" = s."project_id"
      FROM "screens" s
      WHERE s."id" = c."screen_id" AND c."project_id" IS NULL;
    DELETE FROM "agent_conversations" WHERE "project_id" IS NULL;
    DROP INDEX IF EXISTS "idx_agent_conversations_screen_user_updated";
    ALTER TABLE "agent_conversations" DROP COLUMN "screen_id";
  END IF;
END $$;

ALTER TABLE "agent_conversations" ALTER COLUMN "project_id" SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_conversations_project_id_fkey') THEN
    ALTER TABLE "agent_conversations" ADD CONSTRAINT "agent_conversations_project_id_fkey"
      FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'agent_messages_screen_id_fkey') THEN
    ALTER TABLE "agent_messages" ADD CONSTRAINT "agent_messages_screen_id_fkey"
      FOREIGN KEY ("screen_id") REFERENCES "screens"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_agent_conversations_project_user_updated"
  ON "agent_conversations" ("project_id", "user_id", "updated_at");
