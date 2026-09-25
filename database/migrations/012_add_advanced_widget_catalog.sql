-- Keep the standalone SQL catalog aligned with the Prisma runtime catalog.
BEGIN;

INSERT INTO "widget_definitions" (
  "type", "name", "category", "icon", "default_width", "default_height",
  "default_config", "property_schema", "sort_order"
)
VALUES
  ('IMAGE_CHANGER', 'Image Changer', 'BASIC', 'image-down', 200, 140, '{"src":"","value":"off","states":[]}', '{"sections":["design","binding","actions","states"],"bindable":["value","src","visible"]}', 35),
  ('TEXT_INPUT', 'Text Input', 'CONTROL', 'text-cursor-input', 220, 44, '{"value":"","placeholder":"Enter value"}', '{"sections":["design","binding","actions"],"bindable":["value","disabled","visible"]}', 70),
  ('SELECT', 'Select Box', 'CONTROL', 'list-filter', 220, 44, '{"value":"auto","options":[{"label":"Automatic","value":"auto"},{"label":"Manual","value":"manual"}]}', '{"sections":["design","binding","actions"],"bindable":["value","options","disabled","visible"]}', 80),
  ('RADIO_GROUP', 'Radio Group', 'CONTROL', 'list-checks', 260, 48, '{"value":"auto","options":[{"label":"Auto","value":"auto"},{"label":"Manual","value":"manual"}]}', '{"sections":["design","binding","actions"],"bindable":["value","options","disabled","visible"]}', 90),
  ('CHECKBOX', 'Checkbox', 'CONTROL', 'square-check', 150, 40, '{"label":"Enabled","value":true}', '{"sections":["design","binding","actions","states"],"bindable":["value","disabled","visible"]}', 100),
  ('ROCKER_BUTTON', 'Rocker Button', 'CONTROL', 'circle-dot', 180, 48, '{"value":50,"step":1,"unit":"%"}', '{"sections":["design","binding","actions"],"bindable":["value","disabled","visible"]}', 110),
  ('LINEAR_GAUGE', 'Linear Gauge', 'DISPLAY', 'trending-up', 260, 80, '{"label":"Value","min":0,"max":100,"value":50,"unit":"%","color":"#2563eb"}', '{"sections":["design","binding","states"],"bindable":["value","color","visible"]}', 70),
  ('DURATION_DISPLAY', 'Duration Display', 'DISPLAY', 'timer', 180, 44, '{"value":3661}', '{"sections":["design","binding"],"bindable":["value","visible"]}', 80),
  ('QUALITY_DISPLAY', 'Quality Display', 'DISPLAY', 'activity', 260, 84, '{"label":"Quality","value":98,"target":100,"tolerance":5,"unit":"%"}', '{"sections":["design","binding","states"],"bindable":["value","target","visible"]}', 90),
  ('ALARM_INFO', 'Alarm Info', 'DATA', 'triangle-alert', 420, 120, '{"title":"Active alarm","severity":"High","message":"Alarm details","source":"Source"}', '{"sections":["design","binding","actions"]}', 35)
ON CONFLICT ("type") DO UPDATE SET
  "name" = EXCLUDED."name", "category" = EXCLUDED."category", "icon" = EXCLUDED."icon",
  "default_width" = EXCLUDED."default_width", "default_height" = EXCLUDED."default_height",
  "default_config" = EXCLUDED."default_config", "property_schema" = EXCLUDED."property_schema",
  "sort_order" = EXCLUDED."sort_order", "is_active" = true;

COMMIT;
