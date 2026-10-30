import {
  MQTT_MAX_PAYLOAD_BYTES,
  MQTT_QUALITY,
  type MqttDataType,
} from './mqtt.constants';

export interface DecodedMqttValue {
  value: unknown;
  quality: string;
}

/** A value that cannot be written as the tag's data type. */
export class MqttValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MqttValueError';
  }
}

const TRUE_TEXT = new Set(['true', '1', 'on', 'yes']);
const FALSE_TEXT = new Set(['false', '0', 'off', 'no']);

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false };
  }
}

function field(
  value: unknown,
  jsonPath: string,
): { found: boolean; value?: unknown } {
  let current = value;
  for (const name of jsonPath.split('.')) {
    if (current === null || typeof current !== 'object')
      return { found: false };
    const container = current as Record<string, unknown>;
    if (!Object.hasOwn(container, name)) return { found: false };
    current = container[name];
  }
  return { found: true, value: current };
}

/** The value as the data type, or undefined when it does not fit. */
function coerce(raw: unknown, dataType: MqttDataType): unknown {
  switch (dataType) {
    case 'BOOL':
      if (typeof raw === 'boolean') return raw;
      if (typeof raw === 'number') return raw !== 0;
      if (typeof raw === 'string') {
        const text = raw.trim().toLowerCase();
        if (TRUE_TEXT.has(text)) return true;
        if (FALSE_TEXT.has(text)) return false;
      }
      return undefined;
    case 'NUMBER': {
      const number =
        typeof raw === 'number'
          ? raw
          : typeof raw === 'string' && raw.trim()
            ? Number(raw.trim())
            : typeof raw === 'boolean'
              ? Number(raw)
              : NaN;
      return Number.isFinite(number) ? number : undefined;
    }
    case 'STRING':
      return typeof raw === 'string' ? raw : JSON.stringify(raw);
    case 'JSON':
      return raw;
  }
}

/**
 * Value of a received message for a tag. Without a JSON path the payload
 * text is the value (a JSON tag parses it); with one, the payload must be JSON
 * and the field is read.
 */
export function decodeMqttValue(
  payload: Buffer,
  dataType: MqttDataType,
  jsonPath?: string,
): DecodedMqttValue {
  return decodeMqttMessage(payload, [{ dataType, jsonPath }])[0];
}

/**
 * Values of one message for several tags of its topic. The payload is read
 * and parsed as JSON once, whatever the number of tags.
 */
export function decodeMqttMessage(
  payload: Buffer,
  points: readonly { dataType: MqttDataType; jsonPath?: string }[],
): DecodedMqttValue[] {
  if (payload.length > MQTT_MAX_PAYLOAD_BYTES)
    return points.map(() => ({
      value: null,
      quality: MQTT_QUALITY.invalidValue,
    }));
  const text = payload.toString('utf8');
  let parsed: ReturnType<typeof parseJson> | undefined;
  const json = () => (parsed ??= parseJson(text));
  return points.map(({ dataType, jsonPath }) =>
    decodeText(text, json, dataType, jsonPath),
  );
}

function decodeText(
  text: string,
  json: () => ReturnType<typeof parseJson>,
  dataType: MqttDataType,
  jsonPath?: string,
): DecodedMqttValue {
  let raw: unknown = text;
  if (jsonPath) {
    const parsed = json();
    if (!parsed.ok) return { value: null, quality: MQTT_QUALITY.invalidValue };
    const found = field(parsed.value, jsonPath);
    if (!found.found) return { value: null, quality: MQTT_QUALITY.notFound };
    raw = found.value;
  } else if (dataType === 'JSON') {
    const parsed = json();
    raw = parsed.ok ? parsed.value : text;
  }
  const value = coerce(raw, dataType);
  return value === undefined
    ? { value: null, quality: MQTT_QUALITY.invalidValue }
    : { value, quality: MQTT_QUALITY.good };
}

/**
 * Payload written for a tag. With a JSON path the value is wrapped in an
 * object with that field, e.g. {"data":{"setpoint":42}}.
 */
export function encodeMqttWrite(
  value: string | number | boolean,
  dataType: MqttDataType,
  jsonPath?: string,
): string {
  let typed: unknown;
  if (dataType === 'JSON' && typeof value === 'string') {
    const parsed = parseJson(value);
    typed = parsed.ok ? parsed.value : value;
  } else {
    typed = coerce(value, dataType);
  }
  if (typed === undefined)
    throw new MqttValueError(`Value does not fit data type ${dataType}`);
  if (jsonPath) {
    const root: Record<string, unknown> = {};
    let current = root;
    const names = jsonPath.split('.');
    names.slice(0, -1).forEach((name) => {
      const next: Record<string, unknown> = {};
      current[name] = next;
      current = next;
    });
    current[names[names.length - 1]] = typed;
    return JSON.stringify(root);
  }
  if (dataType === 'JSON') return JSON.stringify(typed);
  return String(typed);
}
