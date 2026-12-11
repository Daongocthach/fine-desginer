/**
 * Tag bindings of MODEL_3D scene objects: `obj_<objectId>_<property>`, where
 * property is one the viewer has for every object or a signal key of a
 * generated equipment model (its object's `signals`).
 */

export const OBJECT_PROPERTIES = ['color', 'visible', 'blink', 'speed'];

const OBJECT_BINDING_RE = /^obj_([a-z][a-z0-9]{0,11})_([a-z][a-z0-9]{0,15})$/;

export function parseObjectBindingProperty(
  property: string,
): { id: string; key: string } | undefined {
  const match = OBJECT_BINDING_RE.exec(property);
  return match ? { id: match[1], key: match[2] } : undefined;
}

interface SceneObject {
  id: string;
  name?: string;
  signals: string[];
}

function sceneObjects(config: unknown): SceneObject[] | undefined {
  const objects = (config as { objects?: unknown } | undefined)?.objects;
  if (!Array.isArray(objects)) return undefined;
  return objects.flatMap((object: Record<string, unknown> | null) => {
    if (typeof object?.id !== 'string') return [];
    const signals = Array.isArray(object.signals)
      ? object.signals.flatMap((signal: { key?: unknown } | null) =>
          typeof signal?.key === 'string' ? [signal.key] : [],
        )
      : [];
    return [
      {
        id: object.id,
        name: typeof object.name === 'string' ? object.name : undefined,
        signals,
      },
    ];
  });
}

/**
 * Why `property` is not a valid object binding of a MODEL_3D widget with this
 * config, or `undefined` when it is. Without scene objects in the config only
 * the form is checked.
 */
export function objectBindingError(
  config: unknown,
  property: string,
): string | undefined {
  const parsed = parseObjectBindingProperty(property);
  if (!parsed)
    return `"${property}" không đúng dạng obj_<objectId>_<${OBJECT_PROPERTIES.join('|')}|signal key>.`;
  const objects = sceneObjects(config);
  if (!objects) return undefined;
  const object = objects.find((item) => item.id === parsed.id);
  if (!object) {
    const ids = objects
      .filter((item) => parseObjectBindingProperty(`obj_${item.id}_color`))
      .map((item) => (item.name ? `${item.id} (${item.name})` : item.id));
    return `Không có vật "${parsed.id}" trong scene. ${ids.length ? `Có: ${ids.slice(0, 40).join(', ')}.` : 'Scene chưa có vật nào.'}`;
  }
  const valid = [...OBJECT_PROPERTIES, ...object.signals];
  if (!valid.includes(parsed.key))
    return `Vật ${parsed.id} không có "${parsed.key}"; gắn được: ${valid.join(', ')}.`;
  return undefined;
}

/** `obj_<id>_<key>` from a full property or from `object` + property. */
export function objectBindingProperty(
  object: string | undefined,
  requested: string,
): string | undefined {
  const property = requested.trim();
  if (/^obj_/i.test(property)) return property.toLowerCase();
  if (object) return `obj_${object.trim()}_${property.toLowerCase()}`;
  return undefined;
}
