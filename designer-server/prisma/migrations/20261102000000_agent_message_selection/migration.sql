-- Same as database/migrations/047_agent_message_selection.sql.
-- Widgets selected on the canvas when a chat message was sent, shown under it.
ALTER TABLE "agent_messages" ADD COLUMN "selection" JSONB NOT NULL DEFAULT '[]';
