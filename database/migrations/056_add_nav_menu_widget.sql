-- NAV_MENU: vertical navigation menu (item tree) for master screens. The item targeting the shown
-- screen is highlighted with its parents and their branches open; the widget lays its rows out itself.
BEGIN;

INSERT INTO widget_definitions (
  type, name, category, description, icon, default_width, default_height,
  default_config, property_schema, sort_order
)
VALUES (
  'NAV_MENU',
  'Navigation Menu',
  'LAYOUT',
  'Vertical menu of screens; the item of the shown screen is highlighted and its branch opens',
  'list-tree',
  220,
  420,
  '{"items":[],"background":"transparent"}'::jsonb,
  '{"sections":["design"],"bindable":["visible"]}'::jsonb,
  27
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
