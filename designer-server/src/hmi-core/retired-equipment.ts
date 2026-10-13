/** One-way conversion of retired equipment types. No renderer or catalog entry remains. */
export const RETIRED_EQUIPMENT_TYPES = [
  'TANK',
  'MOTOR',
  'PUMP',
  'VALVE',
  'PIPE',
  'CONVEYOR',
  'FAN',
  'SENSOR',
  'HEATER',
  'CIRCUIT_BREAKER',
] as const;
const ICONS: Record<string, string> = {
  MOTOR: 'cog',
  PUMP: 'rotate-cw',
  VALVE: 'wind',
  CONVEYOR: 'cog',
  FAN: 'fan',
  SENSOR: 'radio-tower',
  HEATER: 'flame',
  CIRCUIT_BREAKER: 'zap',
};
interface ConvertibleWidget {
  type: string;
  config?: Record<string, unknown>;
  props?: Record<string, unknown>;
  definition?: unknown;
}
export function isRetiredEquipmentType(type: string): boolean {
  return (RETIRED_EQUIPMENT_TYPES as readonly string[]).includes(
    type.trim().toUpperCase(),
  );
}
/** IDs, geometry, actions, translations and every binding/transform are preserved verbatim. */
export function migrateRetiredEquipment<T extends ConvertibleWidget>(
  widget: T,
): T {
  const type = widget.type.trim().toUpperCase();
  if (!isRetiredEquipmentType(type)) return widget;
  const original = widget.config ?? widget.props ?? {};
  let visual: Record<string, unknown>;
  if (type === 'TANK') {
    visual = {
      iconSet: 'scada',
      symbol:
        original.shape === 'rect' ? 'horizontal-tank' : 'cylindrical-tank',
      iconLevelProperty: 'value',
      iconLevelColorProperty: 'color',
      scadaLevelMin: original.min ?? 0,
      scadaLevelMax: original.max ?? 100,
      scadaLevelColor: original.fillColor ?? '#38bdf8',
      iconShowValue: true,
    };
  } else if (type === 'PIPE') {
    const vertical = original.direction === 'vertical';
    visual = {
      iconSet: 'svg',
      svg: vertical
        ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 100" preserveAspectRatio="none"><rect x="1" y="0" width="10" height="100" rx="2" fill="currentColor"/></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 12" preserveAspectRatio="none"><rect x="0" y="1" width="100" height="10" rx="2" fill="currentColor"/></svg>',
      iconStatusEnabled: true,
      iconStatusProperty: 'flowing',
      iconShowStatus: false,
      runningColor: original.flowColor ?? '#38bdf8',
      stoppedColor: original.color ?? '#94a3b8',
    };
  } else {
    visual = {
      iconSet: 'lucide',
      icon: ICONS[type],
      iconStatusEnabled: true,
      iconStatusProperty: type === 'VALVE' ? 'open' : 'running',
      ...(type === 'CIRCUIT_BREAKER'
        ? { iconStatusActiveStates: ['closed', 'on', '1', 'true'] }
        : type === 'VALVE'
          ? { iconStatusActiveStates: ['open', 'opened', '1', 'true', 'on'] }
          : {}),
      iconShowStatus:
        original.display !== 'symbol' && original.display !== '3d',
      iconHideGraphic: original.display === 'badge',
    };
  }
  const result = {
    ...widget,
    type: 'ICON',
    config: { ...original, ...visual },
  };
  delete result.definition;
  return result;
}

/** Convert saved widget collections and ScreenDocument references without editing immutable releases. */
export function migrateEquipmentDocument<T>(value: T): T {
  if (!value || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const next = value.map(migrateEquipmentDocument);
    return (next.some((item, i) => item !== value[i]) ? next : value) as T;
  }
  const source = value as Record<string, unknown>;
  let result = source;
  const set = (key: string, next: unknown) => {
    if (next === source[key]) return;
    if (result === source) result = { ...source };
    result[key] = next;
  };
  // User config, transforms, script code and action payloads remain verbatim.
  for (const [key, child] of Object.entries(source)) {
    if (
      !['config', 'props', 'bindings', 'actions', 'meta', 'manifest'].includes(
        key,
      )
    )
      set(key, migrateEquipmentDocument(child));
  }
  if (
    typeof source.type === 'string' &&
    isRetiredEquipmentType(source.type) &&
    (source.config || source.props)
  ) {
    result = migrateRetiredEquipment(
      result as unknown as ConvertibleWidget,
    ) as unknown as Record<string, unknown>;
  }
  const component = source.component as { id?: unknown } | undefined;
  if (
    typeof component?.id === 'string' &&
    component.id.startsWith('builtin:legacy.')
  ) {
    const type = component.id.slice('builtin:legacy.'.length);
    if (isRetiredEquipmentType(type)) {
      const converted = migrateRetiredEquipment({
        type,
        config: (source.props ?? {}) as Record<string, unknown>,
      });
      if (result === source) result = { ...source };
      result.component = { ...component, id: 'builtin:legacy.ICON' };
      result.props = converted.config;
      if (source.meta && typeof source.meta === 'object')
        result.meta = { ...source.meta, legacyType: 'ICON' };
    }
  }
  return result as T;
}
