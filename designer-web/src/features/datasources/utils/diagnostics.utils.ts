import type { DatasourceDiagnostics } from '../types'

export type DiagnosticsHealth = 'ok' | 'error' | 'idle' | 'off'

/** Overall health of a diagnostics row, for its badge. */
export function diagnosticsHealth(row: DatasourceDiagnostics): DiagnosticsHealth {
  if (row.state === 'DRIVER_DISABLED' || row.state === 'UNSUPPORTED') return 'off'
  if (row.state === 'IDLE') return row.connection?.lastError ? 'error' : 'idle'
  return row.reader?.healthy === false || row.connection?.connected === false ? 'error' : 'ok'
}
