import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { integerInRange, requiredText, secretText } from '@/utils/schema.utils'
import { DATABASE_TYPES } from '../constants'
import { isValidDatabaseHost } from '../utils/database-host.utils'

export function createDatabaseConnectionSchema(mode: 'create' | 'edit') {
  return z.object({
    name: requiredText(150),
    type: z.enum(DATABASE_TYPES),
    host: requiredText(253).refine(isValidDatabaseHost, {
      message: validationMessage('databaseConnections.validation.host'),
    }),
    port: integerInRange(1, 65535),
    databaseName: requiredText(128),
    username: requiredText(128),
    password:
      mode === 'create'
        ? secretText(512)
        : z
            .string()
            .max(512, validationMessage('validation.maxLength', { max: 512 })),
    tlsEnabled: z.boolean(),
    tlsVerifyCertificate: z.boolean(),
    connectTimeoutSeconds: integerInRange(1, 60),
  })
}

export interface DatabaseConnectionFormValues {
  name: string
  type: (typeof DATABASE_TYPES)[number]
  host: string
  port: number
  databaseName: string
  username: string
  password: string
  tlsEnabled: boolean
  tlsVerifyCertificate: boolean
  connectTimeoutSeconds: number
}

export const TEST_FIELD_NAMES = [
  'type',
  'host',
  'port',
  'databaseName',
  'username',
  'password',
  'tlsEnabled',
  'tlsVerifyCertificate',
  'connectTimeoutSeconds',
] as const

/** Fields of step 1 (general information) of the connection form. */
export const GENERAL_STEP_FIELDS = ['name', 'type'] as const

/** Fields that must be valid before the database list can be loaded. */
export const DATABASE_LIST_FIELD_NAMES = [
  'type',
  'host',
  'port',
  'username',
  'password',
  'tlsEnabled',
  'tlsVerifyCertificate',
  'connectTimeoutSeconds',
] as const
