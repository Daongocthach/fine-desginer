import { describe, expect, it } from 'vitest'
import { createModbusConnectionSchema, createModbusTagSchema } from '../schemas/modbus.schema'
import type { Datasource } from '../types/datasource.types'
import {
  toCreateModbusPayload,
  toModbusConnectionFormValues,
  toModbusTagFormValues,
  toModbusTagPayload,
} from './modbus.mapper'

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

describe('Modbus connection transports', () => {
  const values = toModbusConnectionFormValues(null)

  it('creates a serial RTU connection as MODBUS_RTU with line settings only', () => {
    const payload = toCreateModbusPayload(
      { ...values, name: 'Meters', transport: 'RTU', path: '/dev/ttyUSB0', baudRate: 19200, parity: 'even' },
      1,
    )
    expect(payload).toEqual({
      name: 'Meters',
      externalId: 'modbus-rtu-1',
      type: 'MODBUS_RTU',
      config: {
        configVersion: 1,
        transport: 'RTU',
        path: '/dev/ttyUSB0',
        baudRate: 19200,
        dataBits: 8,
        parity: 'even',
        stopBits: 1,
        unitId: 1,
        timeoutMs: 3000,
        pollIntervalMs: 1000,
      },
    })
  })

  it('creates RTU over TCP with host and port', () => {
    const payload = toCreateModbusPayload({ ...values, transport: 'RTU_OVER_TCP', host: '10.0.0.5', port: 4001 }, 1)
    expect(payload.type).toBe('MODBUS_RTU')
    expect(payload.config).toMatchObject({ transport: 'RTU_OVER_TCP', host: '10.0.0.5', port: 4001 })
    expect(payload.config).not.toHaveProperty('path')
  })

  it('validates the fields of the chosen transport only', () => {
    const schema = createModbusConnectionSchema([])
    expect(schema.safeParse({ ...values, transport: 'RTU', host: '', path: '/dev/ttyUSB0' }).success).toBe(true)
    const missingPath = schema.safeParse({ ...values, transport: 'RTU', path: '' })
    expect(missingPath.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['path'])
    const unitZero = schema.safeParse({ ...values, transport: 'RTU', path: 'COM3', unitId: 0 })
    expect(unitZero.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['unitId'])
  })

  it('allows several units on one serial port but not the same unit twice', () => {
    const meter: Datasource = {
      id: 'ds-1',
      projectId: 'p1',
      externalId: 'm',
      name: 'Meter 1',
      type: 'MODBUS_RTU',
      config: { transport: 'RTU', path: '/dev/ttyUSB0', unitId: 1 },
    }
    const schema = createModbusConnectionSchema([meter])
    const base = { ...values, name: 'Meter 2', transport: 'RTU' as const, path: '/dev/ttyUSB0' }
    expect(schema.safeParse({ ...base, unitId: 2 }).success).toBe(true)
    expect(schema.safeParse({ ...base, unitId: 1 }).success).toBe(false)
  })

  it('reads a stored RTU config back into the form', () => {
    const form = toModbusConnectionFormValues({
      id: 'ds-1',
      projectId: 'p1',
      externalId: 'm',
      name: 'Meter',
      type: 'MODBUS_RTU',
      config: { transport: 'ASCII', path: 'COM3', baudRate: 4800, parity: 'odd', dataBits: 7, stopBits: 2, unitId: 9 },
    })
    expect(form).toMatchObject({
      transport: 'ASCII',
      path: 'COM3',
      baudRate: 4800,
      parity: 'odd',
      dataBits: 7,
      stopBits: 2,
      unitId: 9,
    })
  })
})
