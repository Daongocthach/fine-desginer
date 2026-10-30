/**
 * MQTT limits. Mirrors designer-server/src/modules/datasources/mqtt/mqtt.constants.ts;
 * keep both in sync.
 */

export const MQTT_TYPE = 'MQTT'

/** Delivery guarantee of subscriptions and writes. */
export const MQTT_QOS = ['0', '1'] as const

export const MQTT_DATA_TYPES = ['NUMBER', 'BOOL', 'STRING', 'JSON'] as const
export type MqttDataType = (typeof MQTT_DATA_TYPES)[number]

export const MQTT_TAG_ACCESS = ['READ', 'READ_WRITE'] as const
export type MqttTagAccess = (typeof MQTT_TAG_ACCESS)[number]

export const MQTT_MAX_TOPIC_LENGTH = 1_024
export const MQTT_MAX_JSON_PATH_LENGTH = 200
/** Field names separated by dots, e.g. data.temperature or values.0. */
export const MQTT_JSON_PATH_PATTERN = /^[A-Za-z0-9_$-]+(\.[A-Za-z0-9_$-]+)*$/
/** Tag names: the server limit of CreateTagDto. */
export const MQTT_TAG_NAME_MAX_LENGTH = 150
export const MQTT_TAG_UNIT_MAX_LENGTH = 50
export const MQTT_USERNAME_MAX_LENGTH = 256
export const MQTT_PASSWORD_MAX_LENGTH = 1_024
export const MQTT_CLIENT_ID_MAX_LENGTH = 128
export const MQTT_MAX_WILL_PAYLOAD_LENGTH = 1_024
