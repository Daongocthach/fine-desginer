import { describe, expect, it } from 'vitest'
import type { ModbusTestResult } from '../types'
import {
  currentModbusTest,
  decodeModbusRegisters,
  isIpv4,
  modbusConfigOf,
  modbusRangeLabel,
  modbusRangeRows,
  modbusStatusKind,
  parseModbusAddress,
  scaleModbusValue,
} from './modbus.utils'

function result(overrides: Partial<ModbusTestResult> = {}): ModbusTestResult {
  return {
    datasourceId: 'd',
    name: 'PLC',
    type: 'MODBUS_TCP',
    supported: true,
    connected: true,
    status: 'READ_OK',
    tagCount: 0,
    checkedAt: new Date('2026-01-01T10:00:00Z').toISOString(),
    latencyMs: 12,
    message: '',
    modbus: { endpointKey: '192.168.1.10:502/1', tcp: { ok: true }, probe: null },
    ...overrides,
  }
}

describe('Modbus decoding (same results as the server)', () => {
  it('decodes 16-bit and 32-bit values in every order', () => {
    expect(decodeModbusRegisters([0xfb2e], 'INT16')).toBe(-1234)
    expect(decodeModbusRegisters([0x3412], 'UINT16', 'BADC')).toBe(0x1234)
    expect(decodeModbusRegisters([0x1122, 0x3344], 'UINT32', 'ABCD')).toBe(287454020)
    expect(decodeModbusRegisters([0x3344, 0x1122], 'UINT32', 'CDAB')).toBe(287454020)
    expect(decodeModbusRegisters([0x2211, 0x4433], 'UINT32', 'BADC')).toBe(287454020)
    expect(decodeModbusRegisters([0x4433, 0x2211], 'UINT32', 'DCBA')).toBe(287454020)
    expect(decodeModbusRegisters([0xfffe, 0xffff], 'INT32', 'CDAB')).toBe(-2)
    expect(decodeModbusRegisters([0x41bc, 0x0000], 'FLOAT32')).toBe(23.5)
    expect(decodeModbusRegisters([0x0000, 0x41bc], 'FLOAT32', 'CDAB')).toBe(23.5)
  })

  it('scales without float noise', () => {
    expect(scaleModbusValue(3, 0.1)).toBe(0.3)
    expect(scaleModbusValue(250, 0.1, -5)).toBe(20)
  })
})

describe('Modbus addresses', () => {
  it('uses zero-based offsets and rejects 4xxxx references', () => {
    expect(parseModbusAddress('HR:0')).toEqual({ area: 'HR', offset: 0 })
    expect(parseModbusAddress('40001')).toBeNull()
    expect(parseModbusAddress('HR:65536')).toBeNull()
  })

  it('shows both registers of a 32-bit value', () => {
    expect(modbusRangeLabel('HR', 100, 'INT16')).toBe('HR 100')
    expect(modbusRangeLabel('HR', 100, 'FLOAT32')).toBe('HR 100–101')
  })

  it('accepts only dotted-quad IPv4', () => {
    expect(isIpv4('192.168.1.10')).toBe(true)
    expect(isIpv4('192.168.1.256')).toBe(false)
    expect(isIpv4('plc.local')).toBe(false)
    expect(isIpv4('::1')).toBe(false)
  })
})

describe('modbusRangeRows', () => {
  const read = { area: 'HR' as const, offset: 10, registers: [0x41bc, 0, 0x0001, 0x0002, 0x0003] }

  it('pairs registers for 32-bit types instead of one value per word', () => {
    const rows = modbusRangeRows(read, 'FLOAT32', 'ABCD')
    expect(rows.map((row) => [row.offset, row.words.length, row.incomplete])).toEqual([
      [10, 2, false],
      [12, 2, false],
      [14, 1, true],
    ])
    expect(rows[0].value).toBe(23.5)
    expect(rows[2].value).toBeNull()
  })

  it('makes one row per register for 16-bit types and per bit for coils', () => {
    expect(modbusRangeRows(read, 'UINT16', 'ABCD')).toHaveLength(5)
    const bits = modbusRangeRows({ area: 'CO', offset: 8, bits: [true, false] }, 'BOOL', 'ABCD')
    expect(bits.map((row) => [row.offset, row.value])).toEqual([
      [8, true],
      [9, false],
    ])
  })
})

describe('connection config and test results', () => {
  it('reads a legacy tcp:// endpoint and defaults', () => {
    expect(modbusConfigOf({ config: { endpoint: 'tcp://192.168.1.10:1502' } })).toEqual(
      expect.objectContaining({ host: '192.168.1.10', port: 1502, unitId: 1, timeoutMs: 3000 }),
    )
    expect(modbusConfigOf({ config: { host: '10.0.0.1', port: 503, unitId: 255 } })).toEqual(
      expect.objectContaining({ host: '10.0.0.1', port: 503, unitId: 255 }),
    )
  })

  it('invalidates a result when host, port or unit changed', () => {
    const now = Date.parse('2026-01-01T10:00:30Z')
    const same = { config: { host: '192.168.1.10', port: 502, unitId: 1 } }
    expect(currentModbusTest(result(), same, now)).toEqual({ result: expect.anything(), fresh: true })
    expect(currentModbusTest(result(), { config: { ...same.config, port: 503 } }, now)).toBeNull()
    expect(currentModbusTest(result(), { config: { ...same.config, unitId: 2 } }, now)).toBeNull()
    expect(currentModbusTest(result(), { config: { ...same.config, host: '192.168.1.11' } }, now)).toBeNull()
  })

  it('does not present an old result as current', () => {
    const later = Date.parse('2026-01-01T10:10:00Z')
    const config = { config: { host: '192.168.1.10', port: 502, unitId: 1 } }
    expect(currentModbusTest(result(), config, later)).toEqual({ result: expect.anything(), fresh: false })
  })

  it('tells an open socket apart from a successful read', () => {
    expect(modbusStatusKind({ status: 'TCP_OK' })).toBe('tcpOnly')
    expect(modbusStatusKind({ status: 'READ_OK' })).toBe('readOk')
    expect(modbusStatusKind({ status: 'MODBUS_EXCEPTION' })).toBe('exception')
    expect(modbusStatusKind({ status: 'CONNECTION_REFUSED' })).toBe('refused')
    expect(modbusStatusKind({ status: 'HOST_NOT_ALLOWED' })).toBe('config')
  })
})
