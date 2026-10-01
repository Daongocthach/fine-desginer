import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { optionalText, requiredText } from '@/utils/schema.utils'
import {
  PROJECT_CODE_MAX_LENGTH,
  PROJECT_CODE_PATTERN,
  PROJECT_DESCRIPTION_MAX_LENGTH,
  PROJECT_NAME_MAX_LENGTH,
} from '../constants'

/** Mirrors CreateProjectDto / UpdateProjectDto. */
export const projectSchema = z.object({
  name: requiredText(PROJECT_NAME_MAX_LENGTH),
  code: optionalText(PROJECT_CODE_MAX_LENGTH).refine((code) => !code || PROJECT_CODE_PATTERN.test(code), {
    message: validationMessage('projects.validation.code'),
  }),
  description: optionalText(PROJECT_DESCRIPTION_MAX_LENGTH),
  status: z.enum(['STOPPED', 'RUNNING']),
  thumbnailUrl: z.string().max(2048, validationMessage('validation.maxLength', { max: 2048 })),
})

export type ProjectFormValues = z.input<typeof projectSchema>

/** The standalone "new project" page only asks for a name and a description. */
export const newProjectSchema = projectSchema.pick({ name: true, description: true })

export type NewProjectFormValues = z.input<typeof newProjectSchema>
