-- 035_event_handlers.sql: Event handlers of a screen (SCREEN_OPEN, SCREEN_CLOSE, TIMER) or of the
-- whole project (RUNTIME_START, TAG_CHANGE; screen_id NULL). Each row is one action of the
-- ordered chain of an event, with the same action model as widget_actions
-- (NAVIGATE_SCREEN, OPEN_POPUP, CLOSE_POPUP, WRITE_TAG, RUN_SCRIPT).
-- Deleting the project or the screen deletes its handlers. New table: no backfill.
-- Idempotent: safe to run more than once.
BEGIN;
CREATE TABLE IF NOT EXISTS event_handlers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE ON UPDATE NO ACTION,
  screen_id uuid REFERENCES screens(id) ON DELETE CASCADE ON UPDATE NO ACTION,
  event varchar(50) NOT NULL,
  action_type varchar(100) NOT NULL,
  target varchar(255),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz(6) NOT NULL DEFAULT now(),
  updated_at timestamptz(6) NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_event_handlers_scope_order
  ON event_handlers (project_id, screen_id, event, sort_order);
CREATE INDEX IF NOT EXISTS idx_event_handlers_screen_id ON event_handlers (screen_id);
COMMIT;
