import { z } from 'zod'
import { TAG_NAME_MAX_LENGTH } from '@/features/datasources/utils/opc-ua.utils'
import { requiredText } from '@/utils/schema.utils'

export const tagNameSchema = z.object({ name: requiredText(TAG_NAME_MAX_LENGTH) })

export type TagNameFormValues = z.input<typeof tagNameSchema>
