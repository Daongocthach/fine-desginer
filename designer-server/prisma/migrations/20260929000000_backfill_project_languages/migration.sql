BEGIN;

-- Give every existing project the same starter language set as newly-created projects.
INSERT INTO "project_languages" ("project_id", "locale", "display_name", "is_default")
SELECT p."id", language."locale", language."display_name", false
FROM "projects" p
CROSS JOIN (
  VALUES
    ('en', 'English'),
    ('zh-TW', '繁體中文'),
    ('zh-CN', '简体中文')
) AS language("locale", "display_name")
ON CONFLICT ("project_id", "locale") DO NOTHING;

-- Materialize source rows from existing top-level widget strings.
INSERT INTO "widget_translations" (
  "project_id", "widget_id", "property", "locale", "value", "status", "source_value"
)
SELECT
  s."project_id",
  w."id",
  field."key",
  source_language."locale",
  field."value",
  'SOURCE'::"TranslationStatus",
  field."value"
FROM "widgets" w
JOIN "screens" s ON s."id" = w."screen_id"
JOIN "project_languages" source_language
  ON source_language."project_id" = s."project_id" AND source_language."is_default" = true
CROSS JOIN LATERAL jsonb_each_text(w."config") AS field("key", "value")
WHERE field."key" IN ('text', 'label', 'title', 'placeholder', 'description', 'tooltip', 'unit')
  AND field."value" <> ''
ON CONFLICT ("widget_id", "property", "locale") DO UPDATE SET
  "value" = EXCLUDED."value",
  "source_value" = EXCLUDED."source_value",
  "status" = 'SOURCE'::"TranslationStatus";

-- Add a small reviewed sample so local/demo projects show populated language columns immediately.
WITH seed("source_value", "en", "zh_tw", "zh_cn") AS (
  VALUES
    ('Text', 'Text', '文字', '文本'),
    ('Flow Rate', 'Flow Rate', '流量', '流量'),
    ('System OK', 'System OK', '系統正常', '系统正常'),
    ('Tank Level', 'Tank Level', '儲槽液位', '储罐液位'),
    ('HỆ THỐNG HOẠT ĐỘNG', 'SYSTEM RUNNING', '系統運行中', '系统运行中'),
    ('ĐANG CHẠY', 'RUNNING', '運行中', '运行中'),
    ('Tốc độ (RPM)', 'Speed (RPM)', '轉速 (RPM)', '转速 (RPM)'),
    ('2 CẢNH BÁO ĐANG KÍCH HOẠT', '2 ACTIVE ALARMS', '2 個警報啟用中', '2 个活动警报')
)
INSERT INTO "widget_translations" (
  "project_id", "widget_id", "property", "locale", "value", "status", "source_value"
)
SELECT
  s."project_id",
  w."id",
  field."key",
  target."locale",
  target."value",
  'MANUAL'::"TranslationStatus",
  field."value"
FROM "widgets" w
JOIN "screens" s ON s."id" = w."screen_id"
CROSS JOIN LATERAL jsonb_each_text(w."config") AS field("key", "value")
JOIN seed ON seed."source_value" = field."value"
CROSS JOIN LATERAL (
  VALUES
    ('en', seed."en"),
    ('zh-TW', seed."zh_tw"),
    ('zh-CN', seed."zh_cn")
) AS target("locale", "value")
JOIN "project_languages" language
  ON language."project_id" = s."project_id" AND language."locale" = target."locale"
WHERE field."key" IN ('text', 'label', 'title', 'placeholder', 'description', 'tooltip', 'unit')
ON CONFLICT ("widget_id", "property", "locale") DO NOTHING;

COMMIT;
