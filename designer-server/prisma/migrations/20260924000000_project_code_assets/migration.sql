BEGIN;
CREATE TABLE "project_code_assets" (
 "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 "project_id" UUID NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "kind" VARCHAR(10) NOT NULL CHECK ("kind" IN ('HTML', 'SCRIPT')),
 "name" VARCHAR(150) NOT NULL,
 "source" TEXT NOT NULL,
 "revision" INTEGER NOT NULL DEFAULT 1,
 "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "project_code_assets_project_id_name_key" ON "project_code_assets"("project_id", "name");
INSERT INTO "widget_definitions" ("type", "name", "category", "icon", "default_width", "default_height", "default_config")
VALUES ('HTML', 'HTML', 'BASIC', 'code', 320, 180, '{}') ON CONFLICT ("type") DO NOTHING;

-- JSON references retain widget compatibility; locks protect concurrent link/delete.
CREATE FUNCTION validate_widget_code_references() RETURNS trigger AS $$
DECLARE asset_id text; expected_kind text; widget_project uuid;
BEGIN
  SELECT project_id INTO widget_project FROM screens WHERE id = NEW.screen_id;
  FOR asset_id, expected_kind IN
    SELECT NEW.config->>'htmlAssetId', 'HTML' UNION ALL SELECT NEW.config->>'scriptAssetId', 'SCRIPT'
  LOOP
    IF asset_id IS NOT NULL AND asset_id <> '' THEN
      PERFORM id FROM project_code_assets
      WHERE id = asset_id::uuid AND project_id = widget_project AND kind = expected_kind
      FOR KEY SHARE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Widget code must belong to the same project and kind' USING ERRCODE = '23503';
      END IF;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER widgets_validate_code BEFORE INSERT OR UPDATE OF config, screen_id ON widgets
FOR EACH ROW EXECUTE FUNCTION validate_widget_code_references();

CREATE FUNCTION restrict_used_project_code() RETURNS trigger AS $$
BEGIN
  -- A project cascade also removes its widgets.
  IF EXISTS (SELECT 1 FROM projects WHERE id = OLD.project_id) AND EXISTS (
    SELECT 1 FROM widgets w JOIN screens s ON s.id = w.screen_id
    WHERE s.project_id = OLD.project_id AND
      (w.config->>'htmlAssetId' = OLD.id::text OR w.config->>'scriptAssetId' = OLD.id::text)
  ) THEN
    RAISE EXCEPTION 'Unlink widgets before deleting this code' USING ERRCODE = '23503';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER project_code_restrict_delete BEFORE DELETE ON project_code_assets
FOR EACH ROW EXECUTE FUNCTION restrict_used_project_code();

COMMIT;
