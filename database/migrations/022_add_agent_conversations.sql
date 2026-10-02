-- Runtime-equivalent migration: designer-server/prisma/migrations/20261006000000_add_agent_conversations
BEGIN;
-- Designer AI assistant chat history. A conversation belongs to one user on one
-- screen; deleting the screen or the user deletes its conversations and messages.
-- No backfill: chats were not persisted before, so both tables start empty.
CREATE TABLE IF NOT EXISTS "agent_conversations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "screen_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(200),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "agent_conversations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "agent_conversations_screen_id_fkey"
        FOREIGN KEY ("screen_id") REFERENCES "screens"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT "agent_conversations_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);

-- USER message ids are the client request ids; image data is never stored (names only).
CREATE TABLE IF NOT EXISTS "agent_messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "mode" VARCHAR(20) NOT NULL,
    "content" TEXT NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'DONE',
    "error" VARCHAR(2000),
    "model" VARCHAR(200),
    "image_names" JSONB NOT NULL DEFAULT '[]',
    "ready_to_design" BOOLEAN NOT NULL DEFAULT false,
    "design_prompt" TEXT,
    "plan_id" UUID,
    "plan_expires_at" TIMESTAMPTZ(6),
    "plan_used_at" TIMESTAMPTZ(6),
    "proposal" JSONB,
    "proposal_state" VARCHAR(20),
    "applied_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "agent_messages_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "agent_messages_conversation_id_fkey"
        FOREIGN KEY ("conversation_id") REFERENCES "agent_conversations"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE INDEX IF NOT EXISTS "idx_agent_conversations_screen_user_updated"
    ON "agent_conversations"("screen_id", "user_id", "updated_at");
CREATE INDEX IF NOT EXISTS "idx_agent_conversations_user_id" ON "agent_conversations"("user_id");
CREATE INDEX IF NOT EXISTS "idx_agent_messages_conversation_created"
    ON "agent_messages"("conversation_id", "created_at");
CREATE UNIQUE INDEX IF NOT EXISTS "agent_messages_plan_id_key" ON "agent_messages"("plan_id");
COMMIT;
