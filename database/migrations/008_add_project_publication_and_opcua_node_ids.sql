BEGIN;

ALTER TABLE "projects"
  ADD COLUMN "published_at" TIMESTAMPTZ;

ALTER TABLE "tags"
  ALTER COLUMN "external_id" TYPE VARCHAR(512),
  ALTER COLUMN "address" TYPE VARCHAR(512);

CREATE FUNCTION invalidate_project_publication() RETURNS trigger AS $$
DECLARE project_uuid uuid;
BEGIN
  IF TG_TABLE_NAME = 'screens' THEN
    project_uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.project_id ELSE NEW.project_id END;
  ELSIF TG_TABLE_NAME = 'widgets' THEN
    SELECT project_id INTO project_uuid FROM screens
    WHERE id = CASE WHEN TG_OP = 'DELETE' THEN OLD.screen_id ELSE NEW.screen_id END;
  ELSIF TG_TABLE_NAME IN ('widget_bindings', 'widget_actions') THEN
    SELECT s.project_id INTO project_uuid
    FROM widgets w JOIN screens s ON s.id = w.screen_id
    WHERE w.id = CASE WHEN TG_OP = 'DELETE' THEN OLD.widget_id ELSE NEW.widget_id END;
  ELSIF TG_TABLE_NAME = 'project_code_assets' THEN
    project_uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.project_id ELSE NEW.project_id END;
  END IF;

  UPDATE projects SET published_at = NULL
  WHERE id = project_uuid AND published_at IS NOT NULL;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER screens_invalidate_publication
BEFORE INSERT OR UPDATE OR DELETE ON screens
FOR EACH ROW EXECUTE FUNCTION invalidate_project_publication();
CREATE TRIGGER widgets_invalidate_publication
BEFORE INSERT OR UPDATE OR DELETE ON widgets
FOR EACH ROW EXECUTE FUNCTION invalidate_project_publication();
CREATE TRIGGER widget_bindings_invalidate_publication
BEFORE INSERT OR UPDATE OR DELETE ON widget_bindings
FOR EACH ROW EXECUTE FUNCTION invalidate_project_publication();
CREATE TRIGGER widget_actions_invalidate_publication
BEFORE INSERT OR UPDATE OR DELETE ON widget_actions
FOR EACH ROW EXECUTE FUNCTION invalidate_project_publication();
CREATE TRIGGER project_code_assets_invalidate_publication
BEFORE INSERT OR UPDATE OR DELETE ON project_code_assets
FOR EACH ROW EXECUTE FUNCTION invalidate_project_publication();

COMMIT;
