import { z } from 'zod'
import { validationMessage } from '@/i18n/validation'
import { requiredText } from '@/utils/schema.utils'

export const FEEDBACK_CATEGORIES = ['bug', 'feature', 'ui', 'performance', 'other'] as const

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]

export const FEEDBACK_SUBJECT_MAX_LENGTH = 120
export const FEEDBACK_MESSAGE_MIN_LENGTH = 10
/** Keeps the `mailto:` link within what common mail clients accept. */
export const FEEDBACK_MESSAGE_MAX_LENGTH = 2000

export const feedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES, validationMessage('validation.required')),
  subject: requiredText(FEEDBACK_SUBJECT_MAX_LENGTH),
  message: requiredText(FEEDBACK_MESSAGE_MAX_LENGTH, FEEDBACK_MESSAGE_MIN_LENGTH),
  includeDeviceInfo: z.boolean(),
})

export type FeedbackFormValues = z.input<typeof feedbackSchema>
