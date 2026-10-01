import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { requiredText } from '@/utils/schema.utils'
import { CONNECTION_NAME_MAX_LENGTH, CONNECTION_PROTOCOL_IDS, ENDPOINT_PATTERN } from '../constants'
import type { Datasource } from '../types'
import { hasDuplicateEndpoint, hasDuplicateName } from '../utils/connection.utils'

/**
 * Connection form schema. Names and endpoints are unique system-wide, so the
 * schema is built with every other existing connection.
 */
export function createConnectionSchema(others: readonly Datasource[]) {
  return z.object({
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
  })
}

export type ConnectionFormValues = z.input<ReturnType<typeof createConnectionSchema>>
