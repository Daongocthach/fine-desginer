/**
 * MQTT limits and defaults. The frontend mirrors these values in
 * designer-web/src/features/datasources/constants/mqtt.constants.ts; keep
 * both in sync.
 */

export const MQTT_TYPE = 'MQTT';

/** Version of the stored connection config (Datasource.config). */
export const MQTT_CONFIG_VERSION = 1;

/** Broker URL schemes the client can open. */
export const MQTT_PROTOCOLS = ['mqtt:', 'mqtts:', 'ws:', 'wss:'] as const;

/** Delivery guarantee of subscriptions and writes; QoS 2 is not offered. */
export const MQTT_QOS = [0, 1] as const;
export type MqttQos = (typeof MQTT_QOS)[number];

/** Time allowed to open the connection, ms. */
export const MQTT_CONNECT_TIMEOUT_MS = {
  default: 5_000,
  min: 1_000,
  max: 30_000,
} as const;
/** Keep-alive sent to the broker, seconds. */
export const MQTT_KEEPALIVE_S = 30;
/** Pause before reconnecting a dropped session, ms (first attempt). */
export const MQTT_RECONNECT_MS = 5_000;
/** Longest pause between reconnect attempts (the pause doubles), ms. */
export const MQTT_RECONNECT_MAX_MS = 60_000;
/** Time a graceful disconnect may take before the socket is closed, ms. */
export const MQTT_CLOSE_TIMEOUT_MS = 2_000;
/** Longest Last Will payload, characters. */
export const MQTT_MAX_WILL_PAYLOAD_LENGTH = 1_024;
/** Connections used only for writes are closed after this long unused. */
export const MQTT_PUBLISHER_IDLE_MS = 5 * 60_000;

/** Longest topic accepted for a tag (the protocol allows 65535 bytes). */
export const MQTT_MAX_TOPIC_LENGTH = 1_024;
/** Longest JSON path inside a payload. */
export const MQTT_MAX_JSON_PATH_LENGTH = 200;
/** Larger messages are not decoded. */
export const MQTT_MAX_PAYLOAD_BYTES = 256 * 1024;

export const MQTT_DATA_TYPES = ['BOOL', 'NUMBER', 'STRING', 'JSON'] as const;
export type MqttDataType = (typeof MQTT_DATA_TYPES)[number];

export const MQTT_TAG_ACCESS = ['READ', 'READ_WRITE', 'WRITE'] as const;
export type MqttTagAccess = (typeof MQTT_TAG_ACCESS)[number];

/** Qualities written for MQTT tags. */
export const MQTT_QUALITY = {
  good: 'GOOD',
  /** The payload could not be read as the tag's data type. */
  invalidValue: 'BAD_INVALID_VALUE',
  /** The JSON path is missing from the payload. */
  notFound: 'BAD_NOT_FOUND',
  configError: 'BAD_CONFIG',
} as const;
