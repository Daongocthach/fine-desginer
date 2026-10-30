import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { optionalText, requiredText } from '@/utils/schema.utils'
import { CONNECTION_NAME_MAX_LENGTH, CONNECTION_PROTOCOL_IDS, ENDPOINT_PATTERN } from '../constants'
import {
  MQTT_CLIENT_ID_MAX_LENGTH,
  MQTT_MAX_TOPIC_LENGTH,
  MQTT_MAX_WILL_PAYLOAD_LENGTH,
  MQTT_PASSWORD_MAX_LENGTH,
  MQTT_QOS,
  MQTT_USERNAME_MAX_LENGTH,
} from '../constants/mqtt.constants'
import type { Datasource } from '../types'
import { hasDuplicateEndpoint, hasDuplicateName } from '../utils/connection.utils'

/**
 * Connection form schema. Names and endpoints are unique system-wide, so the
 * schema is built with every other existing connection.
 */
export function createConnectionSchema(others: readonly Datasource[]) {
  return z
    .object({
      protocol: z.enum(CONNECTION_PROTOCOL_IDS),
      name: requiredText(CONNECTION_NAME_MAX_LENGTH).refine((name) => !hasDuplicateName(others, name), {
        message: validationMessage('connections.form.duplicateName'),
      }),
      endpoint: z
        .string()
        .trim()
        .min(1, validationMessage('validation.required'))
        .regex(ENDPOINT_PATTERN, validationMessage('connections.form.invalidEndpoint'))
        .refine((endpoint) => !hasDuplicateEndpoint(others, endpoint), {
          message: validationMessage('connections.form.duplicateEndpoint'),
        }),
      // MQTT only. An empty password keeps the stored one while the broker URL stays the same.
      username: optionalText(MQTT_USERNAME_MAX_LENGTH),
      password: z
        .string()
        .max(MQTT_PASSWORD_MAX_LENGTH, validationMessage('validation.maxLength', { max: MQTT_PASSWORD_MAX_LENGTH })),
      qos: z.enum(MQTT_QOS),
      clientId: optionalText(MQTT_CLIENT_ID_MAX_LENGTH),
      /** Keep the broker session (subscriptions, QoS 1 messages) while disconnected. */
      persistentSession: z.boolean(),
      willTopic: optionalText(MQTT_MAX_TOPIC_LENGTH).refine((value) => !value || !/[+#]/.test(value), {
        message: validationMessage('mqtt.tag.noWildcards'),
      }),
      willPayload: z
        .string()
        .max(
          MQTT_MAX_WILL_PAYLOAD_LENGTH,
          validationMessage('validation.maxLength', { max: MQTT_MAX_WILL_PAYLOAD_LENGTH }),
        ),
      willRetain: z.boolean(),
    })
    .superRefine((values, context) => {
      if (values.protocol === 'MQTT' && values.persistentSession && !values.clientId?.trim())
        context.addIssue({
          code: 'custom',
          path: ['clientId'],
          message: validationMessage('mqtt.connection.clientIdRequired'),
        })
    })
}

export type ConnectionFormValues = z.input<ReturnType<typeof createConnectionSchema>>
