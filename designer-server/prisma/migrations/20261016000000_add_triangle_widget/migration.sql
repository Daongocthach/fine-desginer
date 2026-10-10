-- TRIANGLE: shape widget type the screen save validates against widget_definitions;
-- RECTANGLE, ELLIPSE and LINE move to the SHAPE category.
-- Same as database/migrations/032_add_triangle_widget.sql.
INSERT INTO "widget_definitions" (
  "type", "name", "category", "description", "icon", "default_width", "default_height",
  "default_config", "property_schema", "sort_order"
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
    '{"fill":"#ffffff","stroke":"#dbe3ef"}',
    '{"sections":["design","binding","actions"],"bindable":["fill","stroke","visible"]}',
    65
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

UPDATE "widget_definitions" SET "category" = 'SHAPE' WHERE "type" IN ('RECTANGLE', 'ELLIPSE', 'LINE');
