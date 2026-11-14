-- FIRST run designer-server/scripts/migrate-popup-widgets.ts --dry-run, then --apply.
-- Equivalent to Prisma 20261117000000_remove_popup_widget; apply only one migration system.
BEGIN;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM widgets WHERE type IN ('POPUP', 'POPUP_BUTTON')) OR EXISTS (
    SELECT 1 FROM screen_documents d,
      LATERAL jsonb_each(COALESCE(d.document::jsonb -> 'nodes', '{}'::jsonb)) n
    WHERE n.value ->> 'variant' = 'popup'
      OR n.value #>> '{meta,legacyType}' = 'POPUP'
  ) THEN
    RAISE EXCEPTION 'Migrate popup widgets with scripts/migrate-popup-widgets.ts --apply before removing their definition';
  END IF;
END $$;
DELETE FROM widget_definitions WHERE type IN ('POPUP', 'POPUP_BUTTON');
COMMIT;
