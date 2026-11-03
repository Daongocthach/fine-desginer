-- Same as designer-server/prisma/migrations/20261102000000_agent_message_selection/migration.sql.
-- Widgets selected on the canvas when a chat message was sent, shown under it.
ALTER TABLE "agent_messages" ADD COLUMN "selection" JSONB NOT NULL DEFAULT '[]';
