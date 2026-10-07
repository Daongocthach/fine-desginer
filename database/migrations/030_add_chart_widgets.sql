-- 030_add_chart_widgets.sql: Add new chart widget types (AREA_CHART, PIE_CHART, DONUT_CHART, SCATTER_CHART)
-- to widget_definitions catalog so screens saving these chart types are validated and persisted.
BEGIN;

INSERT INTO widget_definitions (
  type, name, category, description, icon, default_width, default_height,
  default_config, property_schema, sort_order
)
VALUES
  (
    'AREA_CHART',
    'Area Chart',
    'DATA',
    'Area chart showing continuous trends with standard and stacked area modes',
    'chart-area',
    500,
    260,
    '{"title":"Area Trend","color":"#2563eb","areaMode":"standard"}'::jsonb,
    '{"sections":["design","series","axis"]}'::jsonb,
    46
  ),
  (
    'PIE_CHART',
    'Pie Chart',
    'DATA',
    'Pie chart displaying proportions and distribution of series values',
    'pie-chart',
    360,
    260,
    '{"title":"Distribution","donutHoleSize":0}'::jsonb,
    '{"sections":["design","series"]}'::jsonb,
    47
  ),
  (
    'DONUT_CHART',
    'Donut Chart',
    'DATA',
    'Donut chart displaying relative distribution with customizable inner hole',
    'circle-dot',
    360,
    260,
    '{"title":"Ratio","donutHoleSize":0.6}'::jsonb,
    '{"sections":["design","series"]}'::jsonb,
    48
  ),
  (
    'SCATTER_CHART',
    'Scatter Chart',
    'DATA',
    'Scatter chart displaying paired X and Y coordinate data points',
    'scatter-chart',
    460,
    260,
    '{"title":"Scatter Plot","color":"#2563eb"}'::jsonb,
    '{"sections":["design","series","axis"]}'::jsonb,
    49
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
