-- Same as database/migrations/049_project_screen_theme.sql.
-- Project-wide screen theme and background: screens without their own theme
-- follow screen_theme, screens without their own colour use screen_background
-- (null: the theme's default). Existing projects stay light.
ALTER TABLE "projects" ADD COLUMN "screen_theme" VARCHAR(10) NOT NULL DEFAULT 'light';
ALTER TABLE "projects" ADD COLUMN "screen_background" VARCHAR(100);
