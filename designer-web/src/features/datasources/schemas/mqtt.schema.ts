import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { optionalText, requiredText } from '@/utils/schema.utils'
import {
  MQTT_DATA_TYPES,
  MQTT_JSON_PATH_PATTERN,
  MQTT_MAX_JSON_PATH_LENGTH,
  MQTT_MAX_TOPIC_LENGTH,
  MQTT_TAG_ACCESS,
  MQTT_TAG_NAME_MAX_LENGTH,
  MQTT_TAG_UNIT_MAX_LENGTH,
} from '../constants/mqtt.constants'

/** A topic a value is published on: wildcards are only for subscriptions. */
const topic = (required: boolean) =>
  (required ? requiredText(MQTT_MAX_TOPIC_LENGTH) : optionalText(MQTT_MAX_TOPIC_LENGTH)).refine(
    (value) => !/[+#]/.test(value),
    { message: validationMessage('mqtt.tag.noWildcards') },
  )

/** One MQTT tag: a topic, optionally a field of its JSON payload. */
export const mqttTagSchema = z.object({
  name: requiredText(MQTT_TAG_NAME_MAX_LENGTH),
  topic: topic(true),
  dataType: z.enum(MQTT_DATA_TYPES),
  jsonPath: optionalText(MQTT_MAX_JSON_PATH_LENGTH).refine((value) => !value || MQTT_JSON_PATH_PATTERN.test(value), {
    message: validationMessage('mqtt.tag.invalidJsonPath'),
  }),
  access: z.enum(MQTT_TAG_ACCESS),
  writeTopic: topic(false),
  retain: z.boolean(),
  unit: optionalText(MQTT_TAG_UNIT_MAX_LENGTH),
})

export type MqttTagFormValues = z.input<typeof mqttTagSchema>
