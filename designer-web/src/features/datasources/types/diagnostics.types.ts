/** Collector side of a connection: what is watched and how reading goes. */
export interface DatasourceReaderStats {
  watched: number
  lastCycleAt?: string
  lastCycleMs?: number
  errors: number
  lastError?: string
  lastErrorAt?: string
  healthy: boolean
}

/** Pooled connection to the device or broker. */
export interface DatasourceConnectionStats {
  connected: boolean
  queued?: number
  failures?: number
  lastError?: string
}

export type DatasourceDiagnosticsState = 'DRIVER_DISABLED' | 'UNSUPPORTED' | 'IDLE' | 'READING'

/** One row of `GET /projects/:projectId/datasources/diagnostics`. */
export interface DatasourceDiagnostics {
  datasourceId: string
  name: string
  type: string
  state: DatasourceDiagnosticsState
  tagCount: number
  reader: DatasourceReaderStats | null
  connection: DatasourceConnectionStats | null
}

export interface ProjectDatasourceDiagnostics {
  checkedAt: string
  datasources: DatasourceDiagnostics[]
}
