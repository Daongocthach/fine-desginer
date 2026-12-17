/**
 * Config rules of the SCADA actions and WRITE_TAG modes, shared by the legacy
 * action rows (common/validation/widget-actions.ts) and the document model
 * (document-action-checks.ts). Each check returns a problem message or
 * undefined.
 */
import {
  BIT_WRITE_MODES,
  MAX_ALARM_IDS,
  MAX_FOCUS_3D_DISTANCE,
  MAX_FOCUS_3D_DURATION_MS,
  MAX_FOCUS_3D_PART_KEY_LENGTH,
  MAX_NOTIFY_MESSAGE_LENGTH,
  MAX_WRITE_BIT,
  MIN_FOCUS_3D_DISTANCE,
  MIN_FOCUS_3D_DURATION_MS,
  NOTIFY_TONES,
  WRITE_TAG_MODES,
  type NotifyTone,
  type WriteTagMode,
} from './script-actions';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const LOCALE_RE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
export const MAX_LOCALE_LENGTH = 20;

export function isBitWriteMode(mode: unknown): boolean {
  return (BIT_WRITE_MODES as readonly unknown[]).includes(mode);
}

/** WRITE_TAG `mode` (default `set`) and the `bit` the bit modes need. */
export function writeModeProblem(
  config: Record<string, unknown>,
): string | undefined {
  const mode = config.mode ?? 'set';
  if (!(WRITE_TAG_MODES as readonly unknown[]).includes(mode))
    return `write mode must be one of ${WRITE_TAG_MODES.join(', ')}`;
  if (!isBitWriteMode(mode)) return undefined;
  const bit = config.bit;
  if (
    typeof bit !== 'number' ||
    !Number.isInteger(bit) ||
    bit < 0 ||
    bit > MAX_WRITE_BIT
  )
    return `write mode "${String(mode as WriteTagMode)}" needs config.bit (an integer 0..${MAX_WRITE_BIT})`;
  return undefined;
}

/** Optional alarm id filter / list: at most MAX_ALARM_IDS UUIDs. */
export function alarmIdsProblem(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (
    !Array.isArray(value) ||
    value.length > MAX_ALARM_IDS ||
    !value.every((id) => typeof id === 'string' && UUID_RE.test(id))
  )
    return `config.alarmIds must be an array of at most ${MAX_ALARM_IDS} alarm ids`;
  return undefined;
}

/** Deduplicated alarm ids (call after alarmIdsProblem). */
export function alarmIdsOf(value: unknown): string[] | undefined {
  return Array.isArray(value) ? [...new Set(value as string[])] : undefined;
}

export function notifyProblem(
  config: Record<string, unknown>,
): string | undefined {
  const message =
    typeof config.message === 'string' ? config.message.trim() : '';
  if (!message) return 'NOTIFY needs config.message';
  if (message.length > MAX_NOTIFY_MESSAGE_LENGTH)
    return `config.message must be at most ${MAX_NOTIFY_MESSAGE_LENGTH} characters`;
  if (
    config.tone !== undefined &&
    config.tone !== null &&
    !(NOTIFY_TONES as readonly unknown[]).includes(config.tone)
  )
    return `config.tone must be one of ${NOTIFY_TONES.join(', ')}`;
  return undefined;
}

/** `message` trimmed and `tone` defaulted to `info` (call after notifyProblem). */
export function notifyConfig(config: Record<string, unknown>): {
  message: string;
  tone: NotifyTone;
} {
  return {
    message: String(config.message).trim(),
    tone: (NOTIFY_TONES as readonly unknown[]).includes(config.tone)
      ? (config.tone as NotifyTone)
      : 'info',
  };
}

export function localeProblem(value: unknown): string | undefined {
  if (
    typeof value !== 'string' ||
    value.length > MAX_LOCALE_LENGTH ||
    !LOCALE_RE.test(value)
  )
    return 'SET_LANGUAGE needs config.locale (a language code such as "en" or "vi-VN")';
  return undefined;
}

/**
 * Tag data types that cannot hold an integer (bit modes refused). Unknown or
 * generic numeric types (`NUMBER`) are accepted.
 */
const NON_INTEGER_TYPE_RE =
  /^(BOOL(EAN)?|FLOAT\d*|DOUBLE|L?REAL|DECIMAL|STRING|TEXT|JSON|DATE(TIME)?|TIME|BYTESTRING|LOCALIZEDTEXT|GUID)$/i;

/** Named keys a KEY event may use (config.key); a single printable character is also allowed. */
export const KEY_NAMES = [
  'Enter',
  'Escape',
  'Tab',
  'Delete',
  'Backspace',
  ...Array.from({ length: 12 }, (_, index) => `F${index + 1}`),
] as const;
export const MAX_KEY_LENGTH = 20;

/** KEY action `config.key` problem: required, at most 20 characters, a key name or one printable character. */
export function keyProblem(
  config: Record<string, unknown>,
): string | undefined {
  const key = config.key;
  if (typeof key !== 'string' || key === '')
    return 'KEY needs config.key (a key name or one printable character)';
  if (key.length > MAX_KEY_LENGTH)
    return `config.key must be at most ${MAX_KEY_LENGTH} characters`;
  if ((KEY_NAMES as readonly string[]).includes(key)) return undefined;
  if ([...key].length === 1 && /^\P{C}$/u.test(key)) return undefined;
  return `config.key "${key}" is not supported (${KEY_NAMES.join(', ')}, or one printable character)`;
}

export function isNonIntegerDataType(dataType: string): boolean {
  return NON_INTEGER_TYPE_RE.test(dataType.trim());
}

/** Validates FOCUS_3D config: either `view: "home"` or non-empty `partKey`, plus optional `distance` and `duration`. */
export function focus3dProblem(
  config: Record<string, unknown>,
): string | undefined {
  const view = config.view;
  if (view !== undefined && view !== null && view !== 'home')
    return 'config.view must be "home"';
  const partKey = config.partKey;
  if (partKey !== undefined && partKey !== null) {
    if (
      typeof partKey !== 'string' ||
      partKey.trim().length > MAX_FOCUS_3D_PART_KEY_LENGTH
    )
      return `config.partKey must be a string of at most ${MAX_FOCUS_3D_PART_KEY_LENGTH} characters`;
  }
  const hasPartKey = typeof partKey === 'string' && partKey.trim() !== '';
  if (view !== 'home' && !hasPartKey)
    return 'FOCUS_3D needs config.partKey or config.view: "home"';
  const distance = config.distance;
  if (distance !== undefined && distance !== null) {
    if (
      typeof distance !== 'number' ||
      !Number.isFinite(distance) ||
      distance < MIN_FOCUS_3D_DISTANCE ||
      distance > MAX_FOCUS_3D_DISTANCE
    )
      return `config.distance must be a number between ${MIN_FOCUS_3D_DISTANCE} and ${MAX_FOCUS_3D_DISTANCE}`;
  }
  const duration = config.duration;
  if (duration !== undefined && duration !== null) {
    if (
      typeof duration !== 'number' ||
      !Number.isFinite(duration) ||
      duration < MIN_FOCUS_3D_DURATION_MS ||
      duration > MAX_FOCUS_3D_DURATION_MS
    )
      return `config.duration must be a number between ${MIN_FOCUS_3D_DURATION_MS} and ${MAX_FOCUS_3D_DURATION_MS}`;
  }
  return undefined;
}
