-- Widget catalog: rows for RADIO and CHECKBOX_GROUP (saving them returned 404),
-- and cleanup of default_config keys that leaked into saved widgets or are not
-- read by any renderer. Saved widgets (widgets.config) are not changed.
-- Idempotent: safe to run more than once.
BEGIN;

INSERT INTO "widget_definitions" (
  "type", "name", "category", "description", "icon", "default_width", "default_height",
  "default_config", "property_schema", "sort_order"
)
VALUES
  (
    'RADIO',
    'Radio',
    'CONTROL',
    'Single radio button kept for existing screens; new designs use Radio Group',
    'circle-dot',
    160,
    40,
    '{"label":"Option","value":false}',
    '{"sections":["design","binding","actions"],"bindable":["value","disabled","visible"]}',
    95
  ),
  (
    'CHECKBOX_GROUP',
    'Checkbox Group',
    'CONTROL',
    'Several checkboxes; the value is the list of checked option values',
    'list-checks',
    260,
    48,
    '{"value":[],"options":[{"label":"Option A","value":"a"},{"label":"Option B","value":"b"}]}',
    '{"sections":["design","binding","actions"],"bindable":["value","options","disabled","visible"]}',
    105
  )
ON CONFLICT ("type") DO UPDATE SET
  "name" = EXCLUDED."name",
  "category" = EXCLUDED."category",
  "description" = EXCLUDED."description",
  "icon" = EXCLUDED."icon",
  "default_width" = EXCLUDED."default_width",
  "default_height" = EXCLUDED."default_height",
  "default_config" = EXCLUDED."default_config",
  "property_schema" = EXCLUDED."property_schema",
  "sort_order" = EXCLUDED."sort_order",
  "is_active" = TRUE;

-- Dark-theme colors that made new texts and icons invisible on light screens.
UPDATE "widget_definitions" SET "default_config" = "default_config" - 'color' WHERE "type" = 'TEXT';
UPDATE "widget_definitions" SET "default_config" = "default_config" - 'icon' - 'color' WHERE "type" = 'ICON';
-- Keys no renderer reads.
UPDATE "widget_definitions" SET "default_config" = "default_config" - 'pageSize' WHERE "type" = 'TAG_TABLE';
UPDATE "widget_definitions" SET "default_config" = "default_config" - 'format' WHERE "type" = 'DATETIME';
UPDATE "widget_definitions" SET "default_config" = "default_config" - 'refreshRateMs' WHERE "type" = 'REALTIME_TREND';
UPDATE "widget_definitions" SET "default_config" = "default_config" - 'showAcknowledged' WHERE "type" = 'ALARM_LIST';
-- Same defaults as the designer palette.
UPDATE "widget_definitions"
SET "default_config" = '{"label":"Option","value":false}', "default_width" = 160
WHERE "type" = 'CHECKBOX';
UPDATE "widget_definitions"
SET "default_config" = jsonb_set("default_config", '{chartType}', '"bar"')
WHERE "type" = 'CHART';
-- Kept on purpose: PUSH_BUTTON.confirm, NUMERIC_INPUT.step, REALTIME_TREND.timeWindowSeconds.

COMMIT;
