import { z } from 'zod'
import { integerInRange, optionalText, requiredText } from '@/utils/schema.utils'
import { SCREEN_DESCRIPTION_MAX_LENGTH, SCREEN_NAME_MAX_LENGTH, SCREEN_SIZE_MAX, SCREEN_SIZE_MIN } from '../constants'

/** Mirrors CreateScreenDto; width and height follow the chosen resolution preset. */
export const screenSchema = z.object({
  name: requiredText(SCREEN_NAME_MAX_LENGTH),
  resolutionName: z.string(),
  width: integerInRange(SCREEN_SIZE_MIN, SCREEN_SIZE_MAX),
  height: integerInRange(SCREEN_SIZE_MIN, SCREEN_SIZE_MAX),
  description: optionalText(SCREEN_DESCRIPTION_MAX_LENGTH),
  background: optionalText(100),
  theme: z.enum(['light', 'dark']).optional(),
  /** Root (startup) screen; the server keeps one per project. */
  isStartup: z.boolean(),
  /** Popup screen: opened by OPEN_POPUP actions, never a navigation target. Fixed at creation. */
  isPopup: z.boolean().optional(),
})

export type ScreenFormValues = z.input<typeof screenSchema>
