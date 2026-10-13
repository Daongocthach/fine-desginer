-- Alarms, historian and audit log. Same as database/migrations/036_alarms_history_audit.sql.
ALTER TABLE "tags" ADD COLUMN IF NOT EXISTS "history_enabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "tags" ADD COLUMN IF NOT EXISTS "history_deadband" DOUBLE PRECISION NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS "tag_alarms" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,
    "kind" VARCHAR(20) NOT NULL,
    "limit_value" DOUBLE PRECISION,
    "limit_text" VARCHAR(200),
    "deadband" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "delay_ms" INTEGER NOT NULL DEFAULT 0,
    "priority" INTEGER NOT NULL DEFAULT 2,
    "message" VARCHAR(500) NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tag_alarms_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_tag_alarms_project_id" ON "tag_alarms"("project_id");
CREATE INDEX IF NOT EXISTS "idx_tag_alarms_tag_id" ON "tag_alarms"("tag_id");
ALTER TABLE "tag_alarms" ADD CONSTRAINT "tag_alarms_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "tag_alarms" ADD CONSTRAINT "tag_alarms_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

CREATE TABLE IF NOT EXISTS "alarm_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "alarm_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,
    "priority" INTEGER NOT NULL,
    "message" VARCHAR(500) NOT NULL,
    "value" JSONB,
    "raised_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cleared_at" TIMESTAMPTZ(6),
    "acked_at" TIMESTAMPTZ(6),
    "acked_by" VARCHAR(200),
    CONSTRAINT "alarm_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_alarm_events_project_raised" ON "alarm_events"("project_id", "raised_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_alarm_events_project_open" ON "alarm_events"("project_id", "cleared_at", "acked_at");
CREATE INDEX IF NOT EXISTS "idx_alarm_events_alarm_id" ON "alarm_events"("alarm_id");
ALTER TABLE "alarm_events" ADD CONSTRAINT "alarm_events_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "alarm_events" ADD CONSTRAINT "alarm_events_alarm_id_fkey" FOREIGN KEY ("alarm_id") REFERENCES "tag_alarms"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

CREATE TABLE IF NOT EXISTS "tag_samples" (
    "tag_id" UUID NOT NULL,
    "ts" TIMESTAMPTZ(3) NOT NULL,
    "value_num" DOUBLE PRECISION,
    "value_text" VARCHAR(500),
    "quality" VARCHAR(50) NOT NULL,
    CONSTRAINT "tag_samples_pkey" PRIMARY KEY ("tag_id", "ts")
);
CREATE INDEX IF NOT EXISTS "idx_tag_samples_ts" ON "tag_samples"("ts");

CREATE TABLE IF NOT EXISTS "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID,
    "user_id" UUID,
    "actor" VARCHAR(200),
    "action" VARCHAR(100) NOT NULL,
    "target" VARCHAR(255),
    "detail" JSONB NOT NULL DEFAULT '{}',
    "ip" VARCHAR(100),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "idx_audit_logs_created_at" ON "audit_logs"("created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_audit_logs_project_created" ON "audit_logs"("project_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_audit_logs_action" ON "audit_logs"("action");
