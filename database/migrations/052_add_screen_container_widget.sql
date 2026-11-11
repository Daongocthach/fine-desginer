BEGIN;

INSERT INTO widget_definitions (
  type, name, category, description, icon, default_width, default_height,
  default_config, property_schema, sort_order
)
VALUES (
  'SCREEN_CONTAINER',
  'Screen Container',
  'LAYOUT',
  'Embeds another screen of the project; the shown screen follows a bound or static page value',
  'app-window',
  480,
  300,
  '{"pages":[],"fit":"contain","background":"transparent"}'::jsonb,
  '{"sections":["design"],"bindable":["page","visible"]}'::jsonb,
  26
)
ON CONFLICT (type) DO UPDATE SET
  name = EXCLUDED.name,
  category = EXCLUDED.category,
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  default_width = EXCLUDED.default_width,
  default_height = EXCLUDED.default_height,
  default_config = EXCLUDED.default_config,
  property_schema = EXCLUDED.property_schema,
  sort_order = EXCLUDED.sort_order,
  is_active = TRUE;

COMMIT;
