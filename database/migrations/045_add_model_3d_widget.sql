-- MODEL_3D: 3D model viewer (GLB, STL, OBJ; STEP/IGES/BREP converted to GLB
-- on upload, stored in project_assets with kind MODEL3D).
-- Same as designer-server/prisma/migrations/20261029000000_add_model_3d_widget/migration.sql.
INSERT INTO "widget_definitions" (
  "type", "name", "category", "description", "icon", "default_width", "default_height",
  "default_config", "property_schema", "sort_order"
)
VALUES (
  'MODEL_3D',
  '3D Model',
  'BASIC',
  '3D model viewer with grid, orbit camera and part tree (GLB, STL, OBJ, STEP, IGES)',
  'box',
  480,
  360,
  '{"modelUrl":"","showGrid":true,"allowOrbit":true,"background":"transparent"}',
  '{"sections":["design","binding","actions"],"bindable":["visible"]}',
  35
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
