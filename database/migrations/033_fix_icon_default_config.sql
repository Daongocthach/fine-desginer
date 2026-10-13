-- 033_fix_icon_default_config.sql: Remove the dark-theme "color" and the "icon" default from the
-- ICON catalog row. A default color leaked into SCADA symbols (iconSet "scada") and overrode the
-- symbol's own zone colors; the icon/iconSet defaults come from the designer palette instead.
-- 026 already ran the same cleanup; this repeats it for databases where the row was re-seeded.
-- Saved widgets (widgets.config) are not changed. Idempotent: safe to run more than once.
BEGIN;
UPDATE widget_definitions
SET default_config = default_config - 'color' - 'icon'
WHERE type = 'ICON'
  AND (default_config ? 'color' OR default_config ? 'icon');
COMMIT;
