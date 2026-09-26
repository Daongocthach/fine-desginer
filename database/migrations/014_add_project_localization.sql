BEGIN;

CREATE TYPE "TranslationStatus" AS ENUM ('SOURCE', 'AI', 'MANUAL', 'STALE');

CREATE TABLE project_languages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    locale VARCHAR(35) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_project_languages_project_locale UNIQUE (project_id, locale)
);

CREATE UNIQUE INDEX uq_project_languages_one_default
    ON project_languages(project_id) WHERE is_default = TRUE;
CREATE INDEX idx_project_languages_project_id ON project_languages(project_id);

CREATE TABLE widget_translations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL,
    widget_id UUID NOT NULL REFERENCES widgets(id) ON DELETE CASCADE,
    property VARCHAR(500) NOT NULL,
    locale VARCHAR(35) NOT NULL,
    value TEXT NOT NULL,
    status "TranslationStatus" NOT NULL DEFAULT 'MANUAL',
    source_value TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_widget_translations_widget_property_locale UNIQUE (widget_id, property, locale),
    CONSTRAINT widget_translations_project_id_locale_fkey
        FOREIGN KEY (project_id, locale)
        REFERENCES project_languages(project_id, locale)
        ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX idx_widget_translations_project_locale
    ON widget_translations(project_id, locale);
CREATE INDEX idx_widget_translations_widget_id ON widget_translations(widget_id);

CREATE TRIGGER trg_project_languages_updated_at
BEFORE UPDATE ON project_languages
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER trg_widget_translations_updated_at
BEFORE UPDATE ON widget_translations
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Language and translation changes alter published runtime content.
CREATE OR REPLACE FUNCTION invalidate_project_publication() RETURNS trigger AS $$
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
    ELSIF TG_TABLE_NAME IN ('project_code_assets', 'project_languages', 'widget_translations') THEN
        project_uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.project_id ELSE NEW.project_id END;
    END IF;

    UPDATE projects SET published_at = NULL
    WHERE id = project_uuid AND published_at IS NOT NULL;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER project_languages_invalidate_publication
BEFORE INSERT OR UPDATE OR DELETE ON project_languages
FOR EACH ROW EXECUTE FUNCTION invalidate_project_publication();
CREATE TRIGGER widget_translations_invalidate_publication
BEFORE INSERT OR UPDATE OR DELETE ON widget_translations
FOR EACH ROW EXECUTE FUNCTION invalidate_project_publication();

CREATE FUNCTION validate_widget_translation_project()
RETURNS TRIGGER AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM widgets w
        JOIN screens s ON s.id = w.screen_id
        WHERE w.id = NEW.widget_id AND s.project_id = NEW.project_id
    ) THEN
        RAISE EXCEPTION 'Widget translation project does not match widget project';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER widget_translations_validate_project
BEFORE INSERT OR UPDATE OF project_id, widget_id ON widget_translations
FOR EACH ROW EXECUTE FUNCTION validate_widget_translation_project();

-- Existing projects receive a deterministic source/default locale.
INSERT INTO project_languages (project_id, locale, display_name, is_default)
SELECT id, 'vi', 'Tiếng Việt', TRUE FROM projects;

COMMIT;
