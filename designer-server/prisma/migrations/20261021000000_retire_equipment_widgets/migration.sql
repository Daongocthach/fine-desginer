-- One-way equipment conversion. No widget, binding, action or translation is deleted.
-- Published releases and component versions are immutable: normalize them at read time in code.
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM widget_definitions WHERE type = 'ICON' AND is_active) THEN
    RAISE EXCEPTION 'Active ICON catalog entry is required before retiring equipment widgets';
  END IF;
END $$;

CREATE FUNCTION _fine_equipment_config(kind text, raw_config jsonb) RETURNS jsonb
LANGUAGE sql IMMUTABLE AS $$
  SELECT original || CASE upper(trim(kind))
    WHEN 'TANK' THEN '{"iconSet":"scada","symbol":"cylindrical-tank","iconLevelProperty":"value","iconLevelColorProperty":"color","scadaLevelMin":0,"scadaLevelMax":100,"scadaLevelColor":"#38bdf8","iconShowValue":true}'::jsonb || jsonb_build_object('symbol', CASE WHEN original->>'shape' = 'rect' THEN 'horizontal-tank' ELSE 'cylindrical-tank' END, 'scadaLevelMin', coalesce(nullif(original->'min', 'null'::jsonb), '0'::jsonb), 'scadaLevelMax', coalesce(nullif(original->'max', 'null'::jsonb), '100'::jsonb), 'scadaLevelColor', coalesce(nullif(original->'fillColor', 'null'::jsonb), '"#38bdf8"'::jsonb))
    WHEN 'MOTOR' THEN '{"iconSet":"lucide","icon":"cog","iconStatusEnabled":true,"iconStatusProperty":"running","iconShowStatus":true,"iconHideGraphic":false}'::jsonb || jsonb_build_object('iconShowStatus', coalesce(original->>'display', '') NOT IN ('symbol', '3d'), 'iconHideGraphic', coalesce(original->>'display', '') = 'badge')
    WHEN 'PUMP' THEN '{"iconSet":"lucide","icon":"rotate-cw","iconStatusEnabled":true,"iconStatusProperty":"running","iconShowStatus":true,"iconHideGraphic":false}'::jsonb || jsonb_build_object('iconShowStatus', coalesce(original->>'display', '') NOT IN ('symbol', '3d'), 'iconHideGraphic', coalesce(original->>'display', '') = 'badge')
    WHEN 'VALVE' THEN '{"iconSet":"lucide","icon":"wind","iconStatusEnabled":true,"iconStatusProperty":"open","iconShowStatus":true,"iconHideGraphic":false,"iconStatusActiveStates":["open","opened","1","true","on"]}'::jsonb || jsonb_build_object('iconShowStatus', coalesce(original->>'display', '') NOT IN ('symbol', '3d'), 'iconHideGraphic', coalesce(original->>'display', '') = 'badge')
    WHEN 'PIPE' THEN '{"iconSet":"svg","svg":"<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 12\" preserveAspectRatio=\"none\"><rect x=\"0\" y=\"1\" width=\"100\" height=\"10\" rx=\"2\" fill=\"currentColor\"/></svg>","iconStatusEnabled":true,"iconStatusProperty":"flowing","iconShowStatus":false,"runningColor":"#38bdf8","stoppedColor":"#94a3b8"}'::jsonb || jsonb_build_object('svg', CASE WHEN original->>'direction' = 'vertical' THEN '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 100" preserveAspectRatio="none"><rect x="1" y="0" width="10" height="100" rx="2" fill="currentColor"/></svg>' ELSE '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 12" preserveAspectRatio="none"><rect x="0" y="1" width="100" height="10" rx="2" fill="currentColor"/></svg>' END, 'runningColor', coalesce(nullif(original->'flowColor', 'null'::jsonb), '"#38bdf8"'::jsonb), 'stoppedColor', coalesce(nullif(original->'color', 'null'::jsonb), '"#94a3b8"'::jsonb))
    WHEN 'CONVEYOR' THEN '{"iconSet":"lucide","icon":"cog","iconStatusEnabled":true,"iconStatusProperty":"running","iconShowStatus":true,"iconHideGraphic":false}'::jsonb || jsonb_build_object('iconShowStatus', coalesce(original->>'display', '') NOT IN ('symbol', '3d'), 'iconHideGraphic', coalesce(original->>'display', '') = 'badge')
    WHEN 'FAN' THEN '{"iconSet":"lucide","icon":"fan","iconStatusEnabled":true,"iconStatusProperty":"running","iconShowStatus":true,"iconHideGraphic":false}'::jsonb || jsonb_build_object('iconShowStatus', coalesce(original->>'display', '') NOT IN ('symbol', '3d'), 'iconHideGraphic', coalesce(original->>'display', '') = 'badge')
    WHEN 'SENSOR' THEN '{"iconSet":"lucide","icon":"radio-tower","iconStatusEnabled":true,"iconStatusProperty":"running","iconShowStatus":true,"iconHideGraphic":false}'::jsonb || jsonb_build_object('iconShowStatus', coalesce(original->>'display', '') NOT IN ('symbol', '3d'), 'iconHideGraphic', coalesce(original->>'display', '') = 'badge')
    WHEN 'HEATER' THEN '{"iconSet":"lucide","icon":"flame","iconStatusEnabled":true,"iconStatusProperty":"running","iconShowStatus":true,"iconHideGraphic":false}'::jsonb || jsonb_build_object('iconShowStatus', coalesce(original->>'display', '') NOT IN ('symbol', '3d'), 'iconHideGraphic', coalesce(original->>'display', '') = 'badge')
    WHEN 'CIRCUIT_BREAKER' THEN '{"iconSet":"lucide","icon":"zap","iconStatusEnabled":true,"iconStatusProperty":"running","iconShowStatus":true,"iconHideGraphic":false,"iconStatusActiveStates":["closed","on","1","true"]}'::jsonb || jsonb_build_object('iconShowStatus', coalesce(original->>'display', '') NOT IN ('symbol', '3d'), 'iconHideGraphic', coalesce(original->>'display', '') = 'badge')
    ELSE '{}'::jsonb
  END
  FROM (SELECT CASE WHEN jsonb_typeof(raw_config) = 'object' THEN raw_config ELSE '{}'::jsonb END AS original) AS normalized
$$;

CREATE FUNCTION _fine_equipment_document(value jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE result jsonb; entry record; kind text;
BEGIN
  IF jsonb_typeof(value) = 'array' THEN
    SELECT coalesce(jsonb_agg(_fine_equipment_document(item) ORDER BY ord), '[]'::jsonb)
      INTO result FROM jsonb_array_elements(value) WITH ORDINALITY AS a(item, ord);
    RETURN result;
  ELSIF jsonb_typeof(value) <> 'object' OR value IS NULL THEN RETURN value;
  END IF;
  result := value;
  FOR entry IN SELECT key, val FROM jsonb_each(value) AS j(key, val) LOOP
    IF entry.key NOT IN ('config', 'props', 'bindings', 'actions', 'meta', 'manifest') THEN
      result := jsonb_set(result, ARRAY[entry.key], _fine_equipment_document(entry.val));
    END IF;
  END LOOP;
  kind := upper(trim(value->>'type'));
  IF kind = ANY(ARRAY['TANK','MOTOR','PUMP','VALVE','PIPE','CONVEYOR','FAN','SENSOR','HEATER','CIRCUIT_BREAKER']) AND (value ? 'config' OR value ? 'props') THEN
    result := (result - 'definition') || jsonb_build_object('type', 'ICON', 'config',
      _fine_equipment_config(kind, coalesce(value->'config', value->'props', '{}'::jsonb)));
  END IF;
  kind := replace(value #>> '{component,id}', 'builtin:legacy.', '');
  IF (value #>> '{component,id}') LIKE 'builtin:legacy.%' AND kind = ANY(ARRAY['TANK','MOTOR','PUMP','VALVE','PIPE','CONVEYOR','FAN','SENSOR','HEATER','CIRCUIT_BREAKER']) THEN
    result := jsonb_set(result, '{component,id}', '"builtin:legacy.ICON"'::jsonb);
    result := result || jsonb_build_object('props', _fine_equipment_config(kind, value->'props'));
    IF jsonb_typeof(value->'meta') = 'object' THEN
      result := jsonb_set(result, '{meta,legacyType}', '"ICON"'::jsonb);
    END IF;
  END IF;
  RETURN result;
END $$;

CREATE TEMP TABLE _fine_changed_equipment_screens (id uuid PRIMARY KEY) ON COMMIT DROP;
WITH converted AS (
  UPDATE widgets SET config = _fine_equipment_config(type, config), type = 'ICON', updated_at = now()
    WHERE upper(trim(type)) = ANY(ARRAY['TANK','MOTOR','PUMP','VALVE','PIPE','CONVEYOR','FAN','SENSOR','HEATER','CIRCUIT_BREAKER']) RETURNING screen_id
)
INSERT INTO _fine_changed_equipment_screens SELECT DISTINCT screen_id FROM converted;

WITH converted AS (
  UPDATE screen_documents SET document = jsonb_set(_fine_equipment_document(document), '{revision}', to_jsonb(revision + 1)),
      revision = revision + 1, updated_at = now()
    WHERE _fine_equipment_document(document) IS DISTINCT FROM document RETURNING screen_id
)
INSERT INTO _fine_changed_equipment_screens SELECT screen_id FROM converted ON CONFLICT DO NOTHING;

UPDATE screens SET design_version = design_version + 1, updated_at = now()
  WHERE id IN (SELECT id FROM _fine_changed_equipment_screens);
UPDATE project_symbols SET definition = _fine_equipment_document(definition), revision = revision + 1, updated_at = now()
  WHERE _fine_equipment_document(definition) IS DISTINCT FROM definition;

-- Every FK-referencing widget row has been converted; historical migration files remain unchanged.
DELETE FROM widget_definitions WHERE upper(trim(type)) = ANY(ARRAY['TANK','MOTOR','PUMP','VALVE','PIPE','CONVEYOR','FAN','SENSOR','HEATER','CIRCUIT_BREAKER']);
DROP FUNCTION _fine_equipment_document(jsonb);
DROP FUNCTION _fine_equipment_config(text, jsonb);
COMMIT;
