BEGIN;

INSERT INTO "widget_definitions" (
  "type", "name", "category", "description", "icon", "default_width", "default_height",
  "default_config", "property_schema", "sort_order"
)
VALUES (
  'POPUP',
  'Popup',
  'LAYOUT',
  'Hidden modal container rendered inside its parent widget or screen',
  'panels-top-left',
  600,
  400,
  '{"title":"Popup","background":"#ffffff","borderColor":"#dbe3ef","borderWidth":1,"radius":8,"backdropColor":"rgba(15, 23, 42, 0.55)","closeOnBackdrop":true}',
  '{"sections":["design","actions"],"bindable":["visible"]}',
  25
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

COMMIT;
