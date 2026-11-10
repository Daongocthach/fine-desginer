import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { CONNECTION_NAME_MAX_LENGTH } from '@/features/datasources/constants'
import { optionalText, requiredText } from '@/utils/schema.utils'
import { REST_DESCRIPTION_MAX } from '../constants/rest-api.constants'

/** Save form of a request: the name must be unused by the other saved requests of the project. */
export function createRestSaveSchema(otherNames: readonly string[]) {
  return z.object({
    name: requiredText(CONNECTION_NAME_MAX_LENGTH).refine((name) => !otherNames.includes(name), {
      message: validationMessage('restApi.duplicateName'),
    }),
    description: optionalText(REST_DESCRIPTION_MAX),
  })
}

export type RestSaveValues = z.infer<ReturnType<typeof createRestSaveSchema>>
