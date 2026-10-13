-- Ordered action chains per widget event. Same as database/migrations/034_widget_actions_sort_order.sql.
ALTER TABLE "widget_actions" ADD COLUMN IF NOT EXISTS "sort_order" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS "idx_widget_actions_widget_event_order" ON "widget_actions"("widget_id", "event", "sort_order");
