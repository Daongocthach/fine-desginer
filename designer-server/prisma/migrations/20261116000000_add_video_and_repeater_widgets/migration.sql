-- VIDEO: plays an uploaded project video (MP4/WebM) or an http(s) URL; the source can be bound.
-- REPEATER: container whose child widgets (the item template) repeat once per data item, from a
-- bound tag holding a JSON array or a read-only database query (same keys as DATA_TABLE).
BEGIN;

INSERT INTO widget_definitions (
  type, name, category, description, icon, default_width, default_height,
  default_config, property_schema, sort_order
)
VALUES
  (
    'VIDEO',
    'Video',
    'BASIC',
    'Plays an uploaded MP4/WebM video or a video URL; autoplay, loop, muted and controls are options',
    'clapperboard',
    320,
    180,
    '{"src":"","autoplay":true,"loop":true,"muted":true,"controls":false,"objectFit":"contain"}'::jsonb,
    '{"sections":["design","binding","actions"],"bindable":["src","visible"]}'::jsonb,
    35
  ),
  (
    'REPEATER',
    'Repeater',
    'LAYOUT',
    'Repeats its child widgets once per item of a JSON array tag or database query; {{field}} fills item values',
    'rows-3',
    360,
    240,
    '{"dataSource":"jsonTag","direction":"vertical","columns":2,"gap":8,"itemWidth":360,"itemHeight":56,"maxItems":50,"emptyText":"","background":"transparent"}'::jsonb,
    '{"sections":["design","binding"],"bindable":["items","visible"]}'::jsonb,
    28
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
