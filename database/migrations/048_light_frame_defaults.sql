-- Same as designer-server/prisma/migrations/20261102010000_light_frame_defaults/migration.sql.
-- Dark-theme defaults left in the catalog: widgets created without these keys (the designer
-- agent omits keys equal to the defaults) came out dark with a border. Same values as the
-- designer palette. Saved widgets (widgets.config) are not changed. Idempotent.
BEGIN;

UPDATE widget_definitions
SET default_config = default_config
  || '{"background":"#ffffff","borderColor":"#dbe3ef","borderWidth":1,"radius":12,"shadowSize":"sm"}'::jsonb
WHERE type = 'PANEL';

UPDATE widget_definitions
SET default_config = default_config || '{"fill":"#ffffff","stroke":"#dbe3ef"}'::jsonb
WHERE type IN ('RECTANGLE', 'ELLIPSE');

COMMIT;
