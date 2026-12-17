/** Helpers of convertLegacyScreen (legacy-converter.ts): bindings, actions, container style and ordering. */
import type {
  LegacyAction,
  LegacyBinding,
  LegacyWidget,
} from './legacy-converter';
import { isUuid } from './document-checks';
import type {
  BindingTransform,
  Binding,
  JsonObject,
  NodeAction,
} from './types';
import { popupTagMapOf } from './popup-params';
import {
  normalizeActionType,
  normalizeEventName,
  WRITE_TAG_MODES,
} from './script-actions';

export const CONTAINER_TYPES = new Set([
  'GROUP',
  'PANEL',
  'FRAME',
  'CONTAINER',
  'REPEATER',
]);
const TRANSFORM_KEYS = [
  'multiplier',
  'scale',
  'offset',
  'min',
  'max',
  'decimals',
  'invert',
  'rules',
  'defaultResult',
  'format',
  'formula',
  'formulaTags',
] as const;
const ACTION_MAP: Record<string, NodeAction['type']> = {
  NAVIGATE_SCREEN: 'navigate',
  OPEN_POPUP: 'openPopup',
  CLOSE_POPUP: 'closePopup',
  WRITE_TAG: 'writeTag',
  ACK_ALARMS: 'ackAlarms',
  NOTIFY: 'notify',
  SET_LANGUAGE: 'setLanguage',
  FOCUS_3D: 'focus3d',
};
export function asObject(value: unknown): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (JSON.parse(JSON.stringify(value)) as JsonObject)
    : {};
}
export function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
export function containerStyle(
  config: JsonObject,
): Record<string, string | number> {
  const style: Record<string, string | number> = {};
  if (typeof config.background === 'string')
    style.background = config.background;
  if (typeof config.borderColor === 'string') {
    style.borderColor = config.borderColor;
    style.borderStyle = 'solid';
    style.borderWidth =
      typeof config.borderWidth === 'number' ? config.borderWidth : 1;
  }
  if (typeof config.radius === 'number') style.borderRadius = config.radius;
  if (typeof config.opacity === 'number') style.opacity = config.opacity;
  return style;
}
export function convertBinding(
  binding: LegacyBinding,
): { target: string; binding: Binding } | null {
  if (!binding.property || !isUuid(binding.tagId)) return null;
  const target = binding.property.trim();
  if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,59}$/.test(target)) return null;
  const config = asObject(binding.config ?? binding.transform);
  const transform: BindingTransform = { ...config };
  for (const key of TRANSFORM_KEYS) {
    if (config[key] !== undefined)
      (transform as Record<string, unknown>)[key] = config[key];
  }
  const expression =
    typeof binding.expression === 'string' && binding.expression
      ? binding.expression
      : typeof config.expression === 'string'
        ? config.expression
        : undefined;
  const type = (binding.bindingType ?? 'READ').toUpperCase();
  return {
    target,
    binding: {
      tagId: binding.tagId,
      mode:
        type === 'WRITE' ? 'write' : type === 'TWO_WAY' ? 'readwrite' : 'read',
      ...(Object.keys(transform).length ? { transform } : {}),
      ...(expression ? { expression } : {}),
    },
  };
}
export function convertAction(
  action: LegacyAction,
  fallbackId: string,
): NodeAction | null {
  const type = ACTION_MAP[normalizeActionType(action.action ?? action.type)];
  // Only clicks exist in the document model; other events (load, value
  // change...) stay in meta.legacyActions and run from the widget rows.
  if (normalizeEventName(action.event) !== 'CLICK') return null;
  const event = 'click';
  if (!type) return null;
  const config = asObject(action.config);
  const result: NodeAction = {
    config,
    id: action.id && isUuid(action.id) ? action.id : fallbackId,
    event,
    type,
  };
  if (action.target) result.target = action.target;
  if (type === 'writeTag') {
    const mode = (WRITE_TAG_MODES as readonly unknown[]).includes(config.mode)
      ? (config.mode as (typeof WRITE_TAG_MODES)[number])
      : 'set';
    const value = config.value;
    result.config = {
      ...config,
      mode,
      ...(typeof value === 'number' ||
      typeof value === 'string' ||
      typeof value === 'boolean'
        ? { value }
        : {}),
    };
    if (mode === 'set' && result.config.value === undefined) return null;
  }
  if (type === 'openPopup') {
    // Parameterized popup: the tags it is opened with.
    const tagMap = popupTagMapOf(config);
    if (tagMap)
      result.config = {
        ...config,
        tagMap,
        ...(typeof config.tagPrefix === 'string' && config.tagPrefix
          ? { tagPrefix: config.tagPrefix }
          : {}),
      };
  }
  return result;
}
export function createdTime(widget: LegacyWidget): number {
  if (!widget.createdAt) return 0;
  const time = new Date(widget.createdAt).getTime();
  return Number.isFinite(time) ? time : 0;
}
