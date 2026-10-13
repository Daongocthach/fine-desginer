-- ICON: drop the "color" and "icon" defaults so SCADA symbols keep their own zone colors.
-- Same as database/migrations/033_fix_icon_default_config.sql.
UPDATE "widget_definitions"
SET "default_config" = "default_config" - 'color' - 'icon'
WHERE "type" = 'ICON'
  AND ("default_config" ? 'color' OR "default_config" ? 'icon');
