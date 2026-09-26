BEGIN;

INSERT INTO "widget_definitions" (
  "type", "name", "category", "icon", "default_width", "default_height",
  "default_config", "property_schema", "sort_order"
)
VALUES (
  'LANGUAGE_SELECTOR',
  'Language Selector',
  'NAVIGATION',
  'languages',
  52,
  52,
  '{"color":"#2563eb","iconSize":22}',
  '{"sections":["design"],"bindable":["visible"]}',
  30
)
ON CONFLICT ("type") DO UPDATE SET
  "name" = EXCLUDED."name",
  "category" = EXCLUDED."category",
  "icon" = EXCLUDED."icon",
  "default_width" = EXCLUDED."default_width",
  "default_height" = EXCLUDED."default_height",
  "default_config" = EXCLUDED."default_config",
  "property_schema" = EXCLUDED."property_schema",
  "sort_order" = EXCLUDED."sort_order",
  "is_active" = TRUE;

COMMIT;
