-- One-way fold of basic widget types into kept ones (see src/hmi-core/retired-equipment.ts).
-- No widget, binding, action or translation is deleted; only the type and a few config keys change.
-- Published releases and component versions are immutable: normalize them at read time in code.
BEGIN;
DO $$ BEGIN
  IF (SELECT count(*) FROM widget_definitions
      WHERE type IN ('ICON','IMAGE','SELECT','NUMERIC_VALUE','PROGRESS_BAR') AND is_active) < 5 THEN
    RAISE EXCEPTION 'Active ICON, IMAGE, SELECT, NUMERIC_VALUE and PROGRESS_BAR catalog entries are required before retiring basic widgets';
  END IF;
END $$;

-- One input for text and numbers.
INSERT INTO "widget_definitions" (
  "type", "name", "category", "icon", "default_width", "default_height",
  "default_config", "property_schema", "sort_order"
)
VALUES
  ('INPUT', 'Input', 'CONTROL', 'text-cursor-input', 220, 44, '{"inputType":"text","value":"","placeholder":"Enter value"}', '{"sections":["design","binding","actions"],"bindable":["value","disabled","visible"]}', 50)
ON CONFLICT ("type") DO UPDATE SET
  "name" = EXCLUDED."name", "category" = EXCLUDED."category", "icon" = EXCLUDED."icon",
  "default_width" = EXCLUDED."default_width", "default_height" = EXCLUDED."default_height",
  "default_config" = EXCLUDED."default_config", "property_schema" = EXCLUDED."property_schema",
  "sort_order" = EXCLUDED."sort_order", "is_active" = true;

-- IMAGE picks its picture by value, as IMAGE_CHANGER did.
UPDATE widget_definitions
  SET property_schema = '{"sections":["design","binding","actions","states"],"bindable":["src","value","visible","opacity"]}'::jsonb,
      updated_at = now()
  WHERE type = 'IMAGE';

CREATE FUNCTION _fine_basic_target(kind text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE upper(trim(kind))
    WHEN 'IMAGE_CHANGER' THEN 'IMAGE'
    WHEN 'TEXT_INPUT' THEN 'INPUT'
    WHEN 'NUMERIC_INPUT' THEN 'INPUT'
    WHEN 'RADIO_GROUP' THEN 'SELECT'
    WHEN 'CHECKBOX_GROUP' THEN 'NUMERIC_VALUE'
    WHEN 'LED' THEN 'ICON'
    WHEN 'INDICATOR' THEN 'ICON'
    WHEN 'GAUGE' THEN 'ICON'
    WHEN 'LINEAR_GAUGE' THEN 'PROGRESS_BAR'
    WHEN 'DURATION_DISPLAY' THEN 'NUMERIC_VALUE'
    WHEN 'QUALITY_DISPLAY' THEN 'NUMERIC_VALUE'
  END
$$;

-- LED and status indicator become an icon dot with the same on/off/no-data colors.
CREATE FUNCTION _fine_basic_status_dot(original jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $$
  SELECT jsonb_build_object(
    'iconSet', 'lucide', 'icon', 'circle-dot', 'iconStatusEnabled', true, 'iconStatusProperty', 'value',
    'iconShowStatus', coalesce(original->'showStateText' = 'true'::jsonb, false) OR coalesce(original->'strictData' = 'true'::jsonb, false),
    'runningColor', coalesce(nullif(original->'colorOn', 'null'::jsonb), '"#22c55e"'::jsonb),
    'stoppedColor', coalesce(nullif(original->'colorOff', 'null'::jsonb), '"#475569"'::jsonb),
    'noDataColor', coalesce(nullif(original->'colorNoData', 'null'::jsonb), '"#94a3b8"'::jsonb))
$$;

CREATE FUNCTION _fine_basic_config(kind text, raw_config jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $$
  SELECT original || CASE upper(trim(kind))
    WHEN 'TEXT_INPUT' THEN '{"inputType":"text"}'::jsonb
    WHEN 'NUMERIC_INPUT' THEN '{"inputType":"number"}'::jsonb
    WHEN 'CHECKBOX_GROUP' THEN '{"format":"text"}'::jsonb
    WHEN 'DURATION_DISPLAY' THEN '{"format":"duration"}'::jsonb
    WHEN 'QUALITY_DISPLAY' THEN '{"format":"number"}'::jsonb
    WHEN 'LED' THEN _fine_basic_status_dot(original)
    WHEN 'INDICATOR' THEN _fine_basic_status_dot(original)
    WHEN 'GAUGE' THEN jsonb_build_object('iconSet', 'gauge', 'gaugeLabel',
      CASE WHEN jsonb_typeof(original->'label') = 'string' THEN original->'label' ELSE '""'::jsonb END)
    WHEN 'LINEAR_GAUGE' THEN jsonb_build_object('showValue', true, 'unit',
      CASE WHEN jsonb_typeof(original->'unit') = 'string' THEN original->'unit' ELSE '""'::jsonb END)
    ELSE '{}'::jsonb
  END
  FROM (SELECT CASE WHEN jsonb_typeof(raw_config) = 'object' THEN raw_config ELSE '{}'::jsonb END AS original) AS normalized
$$;

CREATE FUNCTION _fine_basic_document(value jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE result jsonb; entry record; kind text;
BEGIN
  IF jsonb_typeof(value) = 'array' THEN
    SELECT coalesce(jsonb_agg(_fine_basic_document(item) ORDER BY ord), '[]'::jsonb)
      INTO result FROM jsonb_array_elements(value) WITH ORDINALITY AS a(item, ord);
    RETURN result;
  ELSIF jsonb_typeof(value) <> 'object' OR value IS NULL THEN RETURN value;
  END IF;
  result := value;
  FOR entry IN SELECT key, val FROM jsonb_each(value) AS j(key, val) LOOP
    IF entry.key NOT IN ('config', 'props', 'bindings', 'actions', 'meta', 'manifest') THEN
      result := jsonb_set(result, ARRAY[entry.key], _fine_basic_document(entry.val));
    END IF;
  END LOOP;
  kind := upper(trim(value->>'type'));
  IF _fine_basic_target(kind) IS NOT NULL AND (value ? 'config' OR value ? 'props') THEN
    result := (result - 'definition') || jsonb_build_object('type', _fine_basic_target(kind), 'config',
      _fine_basic_config(kind, coalesce(value->'config', value->'props', '{}'::jsonb)));
  END IF;
  kind := replace(value #>> '{component,id}', 'builtin:legacy.', '');
  IF (value #>> '{component,id}') LIKE 'builtin:legacy.%' AND _fine_basic_target(kind) IS NOT NULL THEN
    result := jsonb_set(result, '{component,id}', to_jsonb('builtin:legacy.' || _fine_basic_target(kind)));
    result := result || jsonb_build_object('props', _fine_basic_config(kind, value->'props'));
    IF jsonb_typeof(value->'meta') = 'object' THEN
      result := jsonb_set(result, '{meta,legacyType}', to_jsonb(_fine_basic_target(kind)));
    END IF;
  END IF;
  RETURN result;
END $$;

CREATE TEMP TABLE _fine_changed_basic_screens (id uuid PRIMARY KEY) ON COMMIT DROP;
WITH converted AS (
  UPDATE widgets SET config = _fine_basic_config(type, config), type = _fine_basic_target(type), updated_at = now()
    WHERE _fine_basic_target(type) IS NOT NULL RETURNING screen_id
)
INSERT INTO _fine_changed_basic_screens SELECT DISTINCT screen_id FROM converted;

WITH converted AS (
  UPDATE screen_documents SET document = jsonb_set(_fine_basic_document(document), '{revision}', to_jsonb(revision + 1)),
      revision = revision + 1, updated_at = now()
    WHERE _fine_basic_document(document) IS DISTINCT FROM document RETURNING screen_id
)
INSERT INTO _fine_changed_basic_screens SELECT screen_id FROM converted ON CONFLICT DO NOTHING;

UPDATE screens SET design_version = design_version + 1, updated_at = now()
  WHERE id IN (SELECT id FROM _fine_changed_basic_screens);
UPDATE project_symbols SET definition = _fine_basic_document(definition), revision = revision + 1, updated_at = now()
  WHERE _fine_basic_document(definition) IS DISTINCT FROM definition;

-- Every FK-referencing widget row has been converted; historical migration files remain unchanged.
DELETE FROM widget_definitions WHERE _fine_basic_target(type) IS NOT NULL;
DROP FUNCTION _fine_basic_document(jsonb);
DROP FUNCTION _fine_basic_config(text, jsonb);
DROP FUNCTION _fine_basic_status_dot(jsonb);
DROP FUNCTION _fine_basic_target(text);
COMMIT;
