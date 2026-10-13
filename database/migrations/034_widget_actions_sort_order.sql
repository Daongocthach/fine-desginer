-- 034_widget_actions_sort_order.sql: An event of a widget runs an ordered chain of actions
-- (Navigate, Popup, Write tag, Run script). sort_order is the position of an action within the
-- actions of the same widget and event (0 runs first).
-- Backfill: existing rows get 0; a widget had at most one action per event before, so the order
-- of existing chains does not change. Idempotent: safe to run more than once.
BEGIN;
ALTER TABLE widget_actions
  ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_widget_actions_widget_event_order
  ON widget_actions (widget_id, event, sort_order);
COMMIT;
