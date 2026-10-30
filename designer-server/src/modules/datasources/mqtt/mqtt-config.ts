import {
  MQTT_CONFIG_VERSION,
  MQTT_CONNECT_TIMEOUT_MS,
  MQTT_MAX_TOPIC_LENGTH,
  MQTT_MAX_WILL_PAYLOAD_LENGTH,
  MQTT_PROTOCOLS,
  MQTT_QOS,
  type MqttQos,
} from './mqtt.constants';

/**
 * Connection settings of an MQTT datasource, as stored in Datasource.config.
 * `endpoint` is the broker URL (mqtt://, mqtts://, ws://, wss://); `password`
 * is a secret and never returned by the API.
 */
export interface MqttConnectionConfig {
  configVersion: number;
  endpoint: string;
  username?: string;
  password?: string;
  clientId?: string;
  qos: MqttQos;
  connectTimeoutMs: number;
  /**
   * false keeps the broker session (subscriptions, QoS 1 messages) while
   * disconnected; needs a fixed clientId.
   */
  cleanSession?: false;
  /** Last Will: published by the broker when the session drops unexpectedly. */
  will?: { topic: string; payload: string; retain: boolean };
}

/** A field of the connection config that is missing or out of range. */
export class MqttConfigError extends Error {
  constructor(
    readonly field: keyof MqttConnectionConfig | 'config',
    message: string,
  ) {
    super(message);
    this.name = 'MqttConfigError';
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function optionalText(
  value: unknown,
  field: 'username' | 'password' | 'clientId',
  max: number,
): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string')
    throw new MqttConfigError(field, `${field} must be text`);
  if (value.length > max)
    throw new MqttConfigError(
      field,
      `${field} is longer than ${max} characters`,
    );
  return field === 'password' ? value : value.trim() || undefined;
}

function endpointOf(raw: Record<string, unknown>): string {
  const value = raw.endpoint ?? raw.url;
  if (typeof value !== 'string' || !value.trim())
    throw new MqttConfigError('endpoint', 'Broker URL is required');
  const text = value.trim();
  let url: URL;
  try {
    url = new URL(
      /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `mqtt://${text}`,
    );
  } catch {
    throw new MqttConfigError('endpoint', 'Broker URL is not a valid URL');
  }
  if (!(MQTT_PROTOCOLS as readonly string[]).includes(url.protocol))
    throw new MqttConfigError(
      'endpoint',
      `Broker URL must start with ${MQTT_PROTOCOLS.map((p) => `${p}//`).join(', ')}`,
    );
  if (!url.hostname)
    throw new MqttConfigError('endpoint', 'Broker URL needs a host');
  if (url.username || url.password)
    throw new MqttConfigError(
      'endpoint',
      'Put the user name and password in their own fields, not in the URL',
    );
  return url.toString().replace(/\/$/, '');
}

/** Last Will of the connection; undefined when no topic is set. */
function willOf(value: unknown): MqttConnectionConfig['will'] {
  const will = record(value);
  const topic = typeof will.topic === 'string' ? will.topic.trim() : '';
  if (!topic) return undefined;
  if (
    topic.length > MQTT_MAX_TOPIC_LENGTH ||
    /[+#]/.test(topic) ||
    topic.includes(String.fromCharCode(0))
  )
    throw new MqttConfigError(
      'will',
      'Last Will topic must be a topic without wildcards (+, #)',
    );
  const payload =
    will.payload === undefined || will.payload === null
      ? 'offline'
      : String(will.payload);
  if (payload.length > MQTT_MAX_WILL_PAYLOAD_LENGTH)
    throw new MqttConfigError(
      'will',
      `Last Will payload is longer than ${MQTT_MAX_WILL_PAYLOAD_LENGTH} characters`,
    );
  return { topic, payload, retain: will.retain === true };
}

/**
 * Validates and normalizes the stored or submitted connection config.
 * Throws MqttConfigError with the invalid field.
 */
export function normalizeMqttConfig(raw: unknown): MqttConnectionConfig {
  const config = record(raw);
  const qos =
    config.qos === undefined || config.qos === null ? 0 : Number(config.qos);
  if (!(MQTT_QOS as readonly number[]).includes(qos))
    throw new MqttConfigError('qos', `qos must be ${MQTT_QOS.join(' or ')}`);
  const timeout =
    config.connectTimeoutMs === undefined || config.connectTimeoutMs === null
      ? MQTT_CONNECT_TIMEOUT_MS.default
      : Number(config.connectTimeoutMs);
  if (
    !Number.isInteger(timeout) ||
    timeout < MQTT_CONNECT_TIMEOUT_MS.min ||
    timeout > MQTT_CONNECT_TIMEOUT_MS.max
  )
    throw new MqttConfigError(
      'connectTimeoutMs',
      `connectTimeoutMs must be ${MQTT_CONNECT_TIMEOUT_MS.min}-${MQTT_CONNECT_TIMEOUT_MS.max}`,
    );
  const normalized: MqttConnectionConfig = {
    configVersion: MQTT_CONFIG_VERSION,
    endpoint: endpointOf(config),
    qos: qos as MqttQos,
    connectTimeoutMs: timeout,
  };
  const username = optionalText(config.username, 'username', 256);
  const password = optionalText(config.password, 'password', 1_024);
  const clientId = optionalText(config.clientId, 'clientId', 128);
  if (username) normalized.username = username;
  if (password) normalized.password = password;
  if (clientId) normalized.clientId = clientId;
  if (config.cleanSession === false || config.cleanSession === 'false') {
    if (!clientId)
      throw new MqttConfigError(
        'cleanSession',
        'A persistent session needs a fixed client ID',
      );
    normalized.cleanSession = false;
  }
  const will = willOf(config.will);
  if (will) normalized.will = will;
  return normalized;
}

/** Normalized config, or null when it is invalid. */
export function tryNormalizeMqttConfig(
  raw: unknown,
): MqttConnectionConfig | null {
  try {
    return normalizeMqttConfig(raw);
  } catch {
    return null;
  }
}
