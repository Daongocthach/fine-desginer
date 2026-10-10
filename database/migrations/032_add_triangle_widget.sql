-- 032_add_triangle_widget.sql: Add the TRIANGLE shape widget so screens using it can be saved,
-- and move the existing shapes (RECTANGLE, ELLIPSE, LINE) into the SHAPE category.
-- Saved widgets (widgets.config) are not changed. Idempotent: safe to run more than once.
BEGIN;

INSERT INTO widget_definitions (
  type, name, category, description, icon, default_width, default_height,
  default_config, property_schema, sort_order
)
VALUES
  (
    'TRIANGLE',
    'Triangle',
    'SHAPE',
    'Triangle shape with fill and stroke colors',
    'triangle',
    100,
    100,
    '{"fill":"#ffffff","stroke":"#dbe3ef"}'::jsonb,
    '{"sections":["design","binding","actions"],"bindable":["fill","stroke","visible"]}'::jsonb,
    65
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

UPDATE widget_definitions SET category = 'SHAPE' WHERE type IN ('RECTANGLE', 'ELLIPSE', 'LINE');

COMMIT;
