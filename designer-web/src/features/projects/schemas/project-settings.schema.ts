import { z } from 'zod'
import { integerInRange, optionalText, requiredText } from '@/utils/schema.utils'
import { PROJECT_DESCRIPTION_MAX_LENGTH, PROJECT_NAME_MAX_LENGTH, PROJECT_SCREEN_SIZE_LIMITS } from '../constants'

/** Project settings edited in the designer: name, description, the default screen size and screen look. */
export const projectSettingsSchema = z.object({
  name: requiredText(PROJECT_NAME_MAX_LENGTH),
  description: optionalText(PROJECT_DESCRIPTION_MAX_LENGTH),
  screenWidth: integerInRange(PROJECT_SCREEN_SIZE_LIMITS.minWidth, PROJECT_SCREEN_SIZE_LIMITS.max),
  screenHeight: integerInRange(PROJECT_SCREEN_SIZE_LIMITS.minHeight, PROJECT_SCREEN_SIZE_LIMITS.max),
  screenTheme: z.enum(['light', 'dark']),
  /** Empty: the theme's default background. */
  screenBackground: optionalText(100),
  /** Uploaded runtime favicon; empty: the FinePro logo. */
  runtimeFaviconUrl: z.string().max(2048),
})

export type ProjectSettingsFormValues = z.input<typeof projectSettingsSchema>
export type ProjectSettingsValues = z.output<typeof projectSettingsSchema>
