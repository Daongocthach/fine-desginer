import {
  MQTT_DATA_TYPES,
  MQTT_MAX_JSON_PATH_LENGTH,
  MQTT_MAX_TOPIC_LENGTH,
  MQTT_TAG_ACCESS,
  type MqttDataType,
  type MqttTagAccess,
} from './mqtt.constants';

/** Fields of a tag write that matter for MQTT. */
export interface MqttTagInput {
  address: string;
  dataType: string;
  access?: string | null;
  metadata?: Record<string, unknown> | null;
}

/** Decoding settings kept in Tag.config.mqtt. */
export interface MqttTagSettings {
  /** Field of a JSON payload, e.g. "data.temperature" or "values.0". */
  jsonPath?: string;
  /** Topic written to instead of the read topic, e.g. ".../set". */
  writeTopic?: string;
  /** Writes are kept by the broker for new subscribers. */
  retain?: boolean;
}

export interface MqttPoint extends MqttTagSettings {
  topic: string;
  dataType: MqttDataType;
}

export interface NormalizedMqttTag {
  address: string;
  dataType: MqttDataType;
  access: MqttTagAccess;
  /** Identity on the connection: one tag per topic, field and type. */
  externalId: string;
  /** Tag.config with `mqtt` normalized; other keys are kept. */
  config: Record<string, unknown>;
}

export class MqttTagError extends Error {
  constructor(
    readonly field:
      'address' | 'dataType' | 'access' | 'jsonPath' | 'writeTopic',
    message: string,
  ) {
    super(message);
    this.name = 'MqttTagError';
  }
}

const JSON_PATH = /^[A-Za-z0-9_$-]+(\.[A-Za-z0-9_$-]+)*$/;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** A topic a value is published on: no wildcards, no null character. */
function topicName(value: unknown, field: 'address' | 'writeTopic'): string {
  const topic = typeof value === 'string' ? value.trim() : '';
  if (!topic) throw new MqttTagError(field, 'Topic is required');
  if (topic.length > MQTT_MAX_TOPIC_LENGTH)
    throw new MqttTagError(
      field,
      `Topic is longer than ${MQTT_MAX_TOPIC_LENGTH} characters`,
    );
  if (/[+#]/.test(topic) || topic.includes(String.fromCharCode(0)))
    throw new MqttTagError(
      field,
      'A tag reads one topic: wildcards (+, #) are not allowed',
    );
  return topic;
}

function settingsOf(raw: unknown): MqttTagSettings {
  const mqtt = record(raw);
  const settings: MqttTagSettings = {};
  if (typeof mqtt.jsonPath === 'string' && mqtt.jsonPath.trim()) {
    const jsonPath = mqtt.jsonPath.trim();
    if (
      jsonPath.length > MQTT_MAX_JSON_PATH_LENGTH ||
      !JSON_PATH.test(jsonPath)
    )
      throw new MqttTagError(
        'jsonPath',
        'JSON path is field names separated by dots, e.g. data.temperature',
      );
    settings.jsonPath = jsonPath;
  }
  if (typeof mqtt.writeTopic === 'string' && mqtt.writeTopic.trim())
    settings.writeTopic = topicName(mqtt.writeTopic, 'writeTopic');
  if (mqtt.retain === true) settings.retain = true;
  return settings;
}

function dataTypeOf(value: string): MqttDataType {
  const dataType = value.trim().toUpperCase();
  if (!(MQTT_DATA_TYPES as readonly string[]).includes(dataType))
    throw new MqttTagError(
      'dataType',
      `dataType must be one of ${MQTT_DATA_TYPES.join(', ')}`,
    );
  return dataType as MqttDataType;
}

/**
 * Validates an MQTT tag before it is stored (create, update, bulk).
 * Throws MqttTagError with the invalid field.
 */
export function normalizeMqttTag(input: MqttTagInput): NormalizedMqttTag {
  const topic = topicName(input.address, 'address');
  const dataType = dataTypeOf(input.dataType);
  const access = (input.access ?? 'READ').trim().toUpperCase();
  if (!(MQTT_TAG_ACCESS as readonly string[]).includes(access))
    throw new MqttTagError(
      'access',
      `access must be one of ${MQTT_TAG_ACCESS.join(', ')}`,
    );
  const metadata = record(input.metadata);
  const mqtt = settingsOf(metadata.mqtt);
  return {
    address: topic,
    dataType,
    access: access as MqttTagAccess,
    externalId: mqtt.jsonPath ? `${topic}#${mqtt.jsonPath}` : topic,
    config: { ...metadata, mqtt },
  };
}

/** Point of a stored tag; throws MqttTagError when it is not valid. */
export function mqttPointOf(tag: {
  address: string;
  dataType: string;
  config: unknown;
}): MqttPoint {
  return {
    topic: topicName(tag.address, 'address'),
    dataType: dataTypeOf(tag.dataType),
    ...settingsOf(record(tag.config).mqtt),
  };
}

/**
 * Key of a tag's live value. Type and JSON path are part of it, so the
 * collector can decode a message from the key alone; the topic comes last
 * because it may contain "|".
 */
export function mqttValueKey(point: MqttPoint): string {
  return ['mq', point.dataType, point.jsonPath ?? '', point.topic].join('|');
}

/** Point of a value key, or null for a key of an invalid tag. */
export function parseMqttValueKey(key: string): MqttPoint | null {
  const match = /^mq\|([A-Z]+)\|([^|]*)\|(.+)$/s.exec(key);
  if (!match || !(MQTT_DATA_TYPES as readonly string[]).includes(match[1]))
    return null;
  return {
    dataType: match[1] as MqttDataType,
    ...(match[2] ? { jsonPath: match[2] } : {}),
    topic: match[3],
  };
}
