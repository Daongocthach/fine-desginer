-- HTTP_TABLE: table of the rows of a saved HTTP_API datasource (project datasources). The datasource
-- name and the column paths are stored in the widget config; the designer preview and the runtime call
-- the datasource through the HTTP API call endpoints.
BEGIN;
INSERT INTO widget_definitions (
  type, name, category, description, icon, default_width, default_height,
  default_config, property_schema, sort_order
)
VALUES (
  'HTTP_TABLE',
  'HTTP Table',
  'DATA',
  'Table of the rows a saved HTTP API datasource returns, one column per value path',
  'table-properties',
  640,
  320,
  '{"title":"HTTP Table","httpDatasource":"","httpColumns":[],"httpPageSize":10,"httpRefreshMs":0,"httpShowSearch":true}'::jsonb,
  '{"sections":["design"]}'::jsonb,
  46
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
