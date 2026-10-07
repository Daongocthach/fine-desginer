-- DATA_TABLE: table of the rows a read-only SELECT returns from one of the
-- project's database connections. Same as database/migrations/029_add_data_table_widget.sql.
INSERT INTO "widget_definitions" (
  "type", "name", "category", "description", "icon", "default_width", "default_height",
  "default_config", "property_schema", "sort_order"
)
VALUES (
  'DATA_TABLE',
  'Database Table',
  'DATA',
  'Table of the rows a read-only SQL SELECT returns from a project database connection',
  'table-properties',
  640,
  320,
  '{"dataMaxRows":100,"dataRefreshMs":0,"dataPageSize":10,"dataShowSearch":true}',
  '{"sections":["design"]}',
  45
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
