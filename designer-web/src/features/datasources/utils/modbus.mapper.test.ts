import { describe, expect, it } from 'vitest'
import { createModbusTagSchema } from '../schemas/modbus.schema'
import { toModbusTagFormValues, toModbusTagPayload } from './modbus.mapper'

describe('Modbus tag access', () => {
  it('reads writable access from a stored tag', () => {
    expect(
      toModbusTagFormValues({ name: 'SP', address: 'HR:10', dataType: 'INT16', access: 'READ_WRITE' }).writable,
    ).toBe(true)
    expect(toModbusTagFormValues({ name: 'T', address: 'HR:10', dataType: 'INT16', access: 'READ' }).writable).toBe(
      false,
    )
    expect(toModbusTagFormValues(null).writable).toBe(false)
    // Input registers are never writable.
    expect(
      toModbusTagFormValues({ name: 'T', address: 'IR:0', dataType: 'INT16', access: 'READ_WRITE' }).writable,
    ).toBe(false)
  })

  it('sends READ_WRITE only for a writable coil or holding register', () => {
    const values = toModbusTagFormValues({ name: 'SP', address: 'HR:10', dataType: 'INT16' })
    expect(toModbusTagPayload({ ...values, writable: true }, 'p', 'ds').access).toBe('READ_WRITE')
    expect(toModbusTagPayload(values, 'p', 'ds').access).toBe('READ')
    expect(toModbusTagPayload({ ...values, area: 'IR', writable: true }, 'p', 'ds').access).toBe('READ')
  })

  it('rejects writable input registers in the form', () => {
    const values = toModbusTagFormValues({ name: 'T', address: 'IR:0', dataType: 'INT16' })
    const result = createModbusTagSchema([]).safeParse({ ...values, writable: true })
    expect(result.success).toBe(false)
    expect(result.error?.issues.map((issue) => issue.path.join('.'))).toContain('writable')
    expect(createModbusTagSchema([]).safeParse({ ...values, area: 'HR', writable: true }).success).toBe(true)
  })
})
