-- FINE Designer - Widget catalog and common Designer properties.
BEGIN;

CREATE TABLE "widget_definitions" (
  "type" VARCHAR(100) PRIMARY KEY,
  "name" VARCHAR(150) NOT NULL,
  "category" VARCHAR(50) NOT NULL,
  "description" TEXT,
  "icon" VARCHAR(100),
  "default_width" DOUBLE PRECISION NOT NULL DEFAULT 100,
  "default_height" DOUBLE PRECISION NOT NULL DEFAULT 100,
  "default_config" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "property_schema" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chk_widget_definitions_default_size"
    CHECK ("default_width" > 0 AND "default_height" > 0),
  CONSTRAINT "chk_widget_definitions_sort_order" CHECK ("sort_order" >= 0)
);

-- Preserve any types created before the catalog existed.
INSERT INTO "widget_definitions" ("type", "name", "category", "description")
SELECT DISTINCT
  UPPER("type"),
  INITCAP(REPLACE(LOWER("type"), '_', ' ')),
  'CUSTOM',
  'Legacy widget type migrated automatically'
FROM "widgets"
ON CONFLICT ("type") DO NOTHING;

UPDATE "widgets" SET "type" = UPPER("type");

INSERT INTO "widget_definitions" (
  "type", "name", "category", "icon", "default_width", "default_height",
  "default_config", "property_schema", "sort_order"
)
VALUES
  ('TEXT', 'Text', 'BASIC', 'type', 180, 40, '{"text":"Text","fontSize":16,"color":"#f8fafc"}', '{"sections":["design","binding","actions"],"bindable":["text","visible","color"]}', 10),
  ('NUMERIC_VALUE', 'Numeric Value', 'BASIC', 'binary', 160, 64, '{"value":0,"decimals":1,"unit":""}', '{"sections":["design","binding","actions"],"bindable":["value","visible","color"]}', 20),
  ('IMAGE', 'Image', 'BASIC', 'image', 200, 140, '{"src":"","objectFit":"contain"}', '{"sections":["design","binding","actions"],"bindable":["src","visible","opacity"]}', 30),
  ('ICON', 'Icon', 'BASIC', 'shapes', 48, 48, '{"icon":"circle","color":"#f8fafc"}', '{"sections":["design","binding","actions"],"bindable":["color","visible"]}', 40),
  ('RECTANGLE', 'Rectangle', 'BASIC', 'square', 160, 100, '{"fill":"#1e293b","stroke":"#475569"}', '{"sections":["design","binding","actions"],"bindable":["fill","stroke","visible"]}', 50),
  ('ELLIPSE', 'Ellipse', 'BASIC', 'circle', 100, 100, '{"fill":"#1e293b","stroke":"#475569"}', '{"sections":["design","binding","actions"],"bindable":["fill","stroke","visible"]}', 60),
  ('LINE', 'Line', 'BASIC', 'minus', 160, 2, '{"stroke":"#94a3b8","strokeWidth":2}', '{"sections":["design","binding","actions"],"bindable":["stroke","visible"]}', 70),
  ('PANEL', 'Panel', 'LAYOUT', 'panel-top', 320, 220, '{"background":"#0f172a","borderColor":"#334155"}', '{"sections":["design","actions"],"bindable":["visible"]}', 10),
  ('GROUP', 'Group', 'LAYOUT', 'group', 320, 220, '{}', '{"sections":["design","actions"],"bindable":["visible"]}', 20),
  ('BUTTON', 'Button', 'CONTROL', 'mouse-pointer-click', 140, 48, '{"text":"Button","variant":"primary"}', '{"sections":["design","binding","actions"],"bindable":["text","disabled","visible"]}', 10),
  ('PUSH_BUTTON', 'Push Button', 'CONTROL', 'circle-dot', 140, 48, '{"text":"Push","confirm":false}', '{"sections":["design","binding","actions"],"bindable":["disabled","visible"]}', 20),
  ('TOGGLE_BUTTON', 'Toggle Button', 'CONTROL', 'toggle-right', 140, 48, '{"textOn":"On","textOff":"Off"}', '{"sections":["design","binding","actions","states"],"bindable":["value","disabled","visible"]}', 30),
  ('SWITCH', 'Switch', 'CONTROL', 'switch-camera', 96, 48, '{"label":"Switch"}', '{"sections":["design","binding","actions","states"],"bindable":["value","disabled","visible"]}', 40),
  ('NUMERIC_INPUT', 'Numeric Input', 'CONTROL', 'badge-plus', 160, 48, '{"value":0,"step":1,"decimals":0}', '{"sections":["design","binding","actions"],"bindable":["value","disabled","visible"]}', 50),
  ('SLIDER', 'Slider', 'CONTROL', 'sliders-horizontal', 220, 48, '{"min":0,"max":100,"step":1}', '{"sections":["design","binding","actions"],"bindable":["value","disabled","visible"]}', 60),
  ('LED', 'LED Indicator', 'DISPLAY', 'circle', 80, 80, '{"label":"Status","colorOn":"#22c55e","colorOff":"#475569"}', '{"sections":["design","binding","states"],"bindable":["value","color","visible"]}', 10),
  ('INDICATOR', 'Status Indicator', 'DISPLAY', 'lightbulb', 120, 64, '{"label":"Status","state":"off"}', '{"sections":["design","binding","states"],"bindable":["value","state","visible"]}', 20),
  ('PROGRESS_BAR', 'Progress Bar', 'DISPLAY', 'chart-no-axes-column-increasing', 220, 48, '{"min":0,"max":100,"value":0,"unit":"%"}', '{"sections":["design","binding","states"],"bindable":["value","color","visible"]}', 30),
  ('GAUGE', 'Gauge', 'DISPLAY', 'gauge', 240, 240, '{"min":0,"max":100,"value":0,"unit":""}', '{"sections":["design","binding","states"],"bindable":["value","color","visible"]}', 40),
  ('TANK', 'Tank / Level', 'DISPLAY', 'container', 140, 260, '{"min":0,"max":100,"value":0,"unit":"%"}', '{"sections":["design","binding","states"],"bindable":["value","fillColor","visible"]}', 50),
  ('DATETIME', 'Date & Time', 'DISPLAY', 'clock', 180, 48, '{"format":"yyyy-MM-dd HH:mm:ss"}', '{"sections":["design","binding"],"bindable":["visible"]}', 60),
  ('NAVIGATION_BUTTON', 'Navigate Screen', 'NAVIGATION', 'arrow-right-from-line', 160, 48, '{"text":"Open screen"}', '{"sections":["design","actions"],"actions":["navigate_screen"]}', 10),
  ('POPUP_BUTTON', 'Open Popup', 'NAVIGATION', 'panel-top-open', 160, 48, '{"text":"Open popup"}', '{"sections":["design","actions"],"actions":["open_popup","close_popup"]}', 20),
  ('CHART', 'Chart', 'DATA', 'chart-line', 480, 280, '{"chartType":"line"}', '{"sections":["design","binding","states"],"bindable":["series","visible"]}', 10),
  ('REALTIME_TREND', 'Realtime Trend', 'DATA', 'chart-spline', 560, 320, '{"timeWindowSeconds":300,"refreshRateMs":1000}', '{"sections":["design","binding"],"bindable":["series","visible"]}', 20),
  ('ALARM_LIST', 'Alarm List', 'DATA', 'triangle-alert', 640, 320, '{"showAcknowledged":true,"pageSize":20}', '{"sections":["design","binding","actions"]}', 30),
  ('TAG_TABLE', 'Tag Value Table', 'DATA', 'table-properties', 560, 320, '{"pageSize":20}', '{"sections":["design","binding"]}', 40),
  ('MOTOR', 'Motor', 'INDUSTRIAL', 'circle-cog', 120, 120, '{"state":"stopped"}', '{"sections":["design","binding","actions","states"],"bindable":["running","alarm","visible"]}', 10),
  ('PUMP', 'Pump', 'INDUSTRIAL', 'circle-dot-dashed', 120, 120, '{"state":"stopped"}', '{"sections":["design","binding","actions","states"],"bindable":["running","alarm","visible"]}', 20),
  ('VALVE', 'Valve', 'INDUSTRIAL', 'bow-tie', 100, 100, '{"state":"closed"}', '{"sections":["design","binding","actions","states"],"bindable":["open","alarm","visible"]}', 30),
  ('PIPE', 'Pipe', 'INDUSTRIAL', 'move-horizontal', 180, 24, '{"direction":"horizontal","flowing":false}', '{"sections":["design","binding","states"],"bindable":["flowing","color","visible"]}', 40),
  ('CONVEYOR', 'Conveyor', 'INDUSTRIAL', 'move-right', 260, 80, '{"state":"stopped"}', '{"sections":["design","binding","actions","states"],"bindable":["running","alarm","visible"]}', 50),
  ('FAN', 'Fan', 'INDUSTRIAL', 'fan', 120, 120, '{"state":"stopped"}', '{"sections":["design","binding","states"],"bindable":["running","speed","alarm"]}', 60),
  ('SENSOR', 'Sensor', 'INDUSTRIAL', 'radio-tower', 100, 100, '{"state":"normal"}', '{"sections":["design","binding","states"],"bindable":["value","alarm","visible"]}', 70),
  ('HEATER', 'Heater', 'INDUSTRIAL', 'flame', 120, 120, '{"state":"off"}', '{"sections":["design","binding","actions","states"],"bindable":["running","temperature","alarm"]}', 80),
  ('CIRCUIT_BREAKER', 'Circuit Breaker', 'INDUSTRIAL', 'zap', 100, 140, '{"state":"open"}', '{"sections":["design","binding","actions","states"],"bindable":["closed","trip","alarm"]}', 90)
ON CONFLICT ("type") DO UPDATE SET
  "name" = EXCLUDED."name",
  "category" = EXCLUDED."category",
  "icon" = EXCLUDED."icon",
  "default_width" = EXCLUDED."default_width",
  "default_height" = EXCLUDED."default_height",
  "default_config" = EXCLUDED."default_config",
  "property_schema" = EXCLUDED."property_schema",
  "sort_order" = EXCLUDED."sort_order";

ALTER TABLE "widgets"
  ADD COLUMN "parent_widget_id" UUID,
  ADD COLUMN "rotation" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "visible" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "locked" BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT "chk_widgets_size" CHECK ("width" > 0 AND "height" > 0),
  ADD CONSTRAINT "chk_widgets_rotation" CHECK ("rotation" BETWEEN -36000 AND 36000),
  ADD CONSTRAINT "widgets_type_fkey" FOREIGN KEY ("type")
    REFERENCES "widget_definitions"("type") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "widgets_parent_widget_id_fkey" FOREIGN KEY ("parent_widget_id")
    REFERENCES "widgets"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

CREATE INDEX "idx_widget_definitions_category_sort"
  ON "widget_definitions"("category", "sort_order");
CREATE INDEX "idx_widget_definitions_active"
  ON "widget_definitions"("is_active");
CREATE INDEX "idx_widgets_parent_widget_id"
  ON "widgets"("parent_widget_id");

CREATE TRIGGER "trg_widget_definitions_updated_at"
  BEFORE UPDATE ON "widget_definitions"
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

COMMIT;

