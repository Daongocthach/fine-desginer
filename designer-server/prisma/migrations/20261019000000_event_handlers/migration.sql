-- Screen- and project-level event handlers. Same as database/migrations/035_event_handlers.sql.
CREATE TABLE IF NOT EXISTS "event_handlers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "screen_id" UUID,
    "event" VARCHAR(50) NOT NULL,
    "action_type" VARCHAR(100) NOT NULL,
    "target" VARCHAR(255),
    "config" JSONB NOT NULL DEFAULT '{}',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "event_handlers_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_event_handlers_scope_order" ON "event_handlers"("project_id", "screen_id", "event", "sort_order");
CREATE INDEX IF NOT EXISTS "idx_event_handlers_screen_id" ON "event_handlers"("screen_id");
ALTER TABLE "event_handlers" ADD CONSTRAINT "event_handlers_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "event_handlers" ADD CONSTRAINT "event_handlers_screen_id_fkey" FOREIGN KEY ("screen_id") REFERENCES "screens"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
