import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { optionalText, requiredText } from '@/utils/schema.utils'
import { PROJECT_CODE_MAX_LENGTH, PROJECT_CODE_PATTERN, PROJECT_NAME_MAX_LENGTH } from '../constants'

/** Select value meaning "leave this connection unconfigured". */
export const UNMAPPED_DATASOURCE = '__none__'
/** Select value meaning "create the connection in the imported project". */
export const CREATE_DATASOURCE = '__create__'

/** Mirrors CommitProjectImportDto; `mappings` is keyed by the package's connection id. */
export const projectImportSchema = z.object({
  name: requiredText(PROJECT_NAME_MAX_LENGTH),
  code: optionalText(PROJECT_CODE_MAX_LENGTH).refine((code) => !code || PROJECT_CODE_PATTERN.test(code), {
    message: validationMessage('projects.validation.code'),
  }),
  mappings: z.record(z.string(), z.string().min(1, validationMessage('validation.required'))),
})

export type ProjectImportFormValues = z.input<typeof projectImportSchema>
