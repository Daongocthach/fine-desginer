import type { Tag, TagPayload, TagUpdatePayload } from '@/features/tags/types'
import { MQTT_DATA_TYPES, type MqttDataType } from '../constants/mqtt.constants'
import type { MqttTagFormValues } from '../schemas/mqtt.schema'

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

/** Decoding settings stored in Tag.config.mqtt. */
export function mqttSettingsOf(tag: Pick<Tag, 'config'>): { jsonPath?: string; writeTopic?: string; retain?: boolean } {
  const mqtt = record(record(tag.config).mqtt)
  return {
    jsonPath: typeof mqtt.jsonPath === 'string' ? mqtt.jsonPath : undefined,
    writeTopic: typeof mqtt.writeTopic === 'string' ? mqtt.writeTopic : undefined,
    retain: mqtt.retain === true,
  }
}

export function emptyMqttTagValues(): MqttTagFormValues {
  return {
    name: '',
    topic: '',
    dataType: 'NUMBER',
    jsonPath: '',
    access: 'READ',
    writeTopic: '',
    retain: false,
    unit: '',
  }
}

export function toMqttTagFormValues(tag: Tag): MqttTagFormValues {
  const settings = mqttSettingsOf(tag)
  const dataType = tag.dataType.toUpperCase()
  return {
    name: tag.name,
    topic: tag.address,
    dataType: (MQTT_DATA_TYPES as readonly string[]).includes(dataType) ? (dataType as MqttDataType) : 'STRING',
    jsonPath: settings.jsonPath ?? '',
    access: tag.access?.toUpperCase() === 'READ' || !tag.access ? 'READ' : 'READ_WRITE',
    writeTopic: settings.writeTopic ?? '',
    retain: settings.retain ?? false,
    unit: tag.unit ?? '',
  }
}

/** Tag.config of the form; other keys of an existing config are kept. */
function metadataOf(values: MqttTagFormValues, current?: Tag['config']): Record<string, unknown> {
  const writable = values.access !== 'READ'
  const mqtt: Record<string, unknown> = {}
  if (values.jsonPath?.trim()) mqtt.jsonPath = values.jsonPath.trim()
  if (writable && values.writeTopic?.trim()) mqtt.writeTopic = values.writeTopic.trim()
  if (writable && values.retain) mqtt.retain = true
  return { ...record(current), mqtt }
}

export function toCreateMqttTagPayload(values: MqttTagFormValues, projectId: string, datasourceId: string): TagPayload {
  const topic = values.topic.trim()
  const jsonPath = values.jsonPath?.trim()
  return {
    projectId,
    datasourceId,
    externalId: jsonPath ? `${topic}#${jsonPath}` : topic,
    name: values.name.trim(),
    address: topic,
    dataType: values.dataType,
    access: values.access,
    unit: values.unit?.trim() || undefined,
    metadata: metadataOf(values),
  }
}

export function toUpdateMqttTagPayload(values: MqttTagFormValues, tag: Tag): TagUpdatePayload {
  return {
    name: values.name.trim(),
    address: values.topic.trim(),
    dataType: values.dataType,
    access: values.access,
    unit: values.unit?.trim() || null,
    metadata: metadataOf(values, tag.config),
  }
}
