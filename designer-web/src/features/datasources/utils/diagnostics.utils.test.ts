import { describe, expect, it } from 'vitest'
import type { DatasourceDiagnostics } from '../types'
import { diagnosticsHealth } from './diagnostics.utils'

const row = (overrides: Partial<DatasourceDiagnostics>): DatasourceDiagnostics => ({
  datasourceId: 'ds',
  name: 'PLC',
  type: 'MODBUS_TCP',
  state: 'READING',
  tagCount: 3,
  reader: { watched: 3, errors: 0, healthy: true },
  connection: { connected: true },
  ...overrides,
})

describe('diagnosticsHealth', () => {
  it('is ok while reading a healthy device', () => {
    expect(diagnosticsHealth(row({}))).toBe('ok')
  })

  it('reports a failing read or a closed link', () => {
    expect(diagnosticsHealth(row({ reader: { watched: 3, errors: 2, healthy: false } }))).toBe('error')
    expect(diagnosticsHealth(row({ connection: { connected: false } }))).toBe('error')
  })

  it('separates idle and switched-off connections', () => {
    expect(diagnosticsHealth(row({ state: 'IDLE', reader: null, connection: null }))).toBe('idle')
    expect(
      diagnosticsHealth(row({ state: 'IDLE', reader: null, connection: { connected: false, lastError: 'x' } })),
    ).toBe('error')
    expect(diagnosticsHealth(row({ state: 'DRIVER_DISABLED' }))).toBe('off')
  })
})
