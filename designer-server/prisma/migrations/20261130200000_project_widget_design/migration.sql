-- Same as database/migrations/061_project_widget_design.sql.
-- Project widget theme (accent, font, corner radius, light/dark colours) and named widget styles.
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "hmi_theme" JSONB;
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "widget_styles" JSONB NOT NULL DEFAULT '[]'::jsonb;
