-- Same as designer-server/prisma/migrations/20261024000000_personal_access_tokens.
-- Personal access tokens of external tools (MCP: Claude Code, VSCode). Only the SHA-256 hash is stored.
CREATE TABLE IF NOT EXISTS "personal_access_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "token_hash" VARCHAR(64) NOT NULL,
  "prefix" VARCHAR(16) NOT NULL,
  "scope" VARCHAR(20) NOT NULL DEFAULT 'READ',
  "expires_at" TIMESTAMPTZ(6),
  "last_used_at" TIMESTAMPTZ(6),
  "revoked_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "personal_access_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "personal_access_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "personal_access_tokens_token_hash_key" ON "personal_access_tokens"("token_hash");
CREATE INDEX IF NOT EXISTS "idx_personal_access_tokens_user_id" ON "personal_access_tokens"("user_id");
