import { z } from 'zod'
import { requiredText } from '@/utils/schema.utils'

export const modbusWriteSchema = z.object({ value: requiredText(100) })
export type ModbusWriteFormValues = z.infer<typeof modbusWriteSchema>
