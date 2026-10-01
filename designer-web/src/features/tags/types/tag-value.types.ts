/** Where live values come from: the built-in simulator or the configured connections. */
export type TagValueMode = 'simulator' | 'live'

/** Who reads the values; the server keeps separate watch lists for editing and runtime. */
export type TagValueConsumer = 'designer' | 'runtime'

export interface TagValueState {
  value: unknown
  quality: string
  timestamp: string
  datasourceId: string
}

/** Latest reading per tag ID. */
export type TagValueSnapshot = Record<string, TagValueState>

export interface TagValueSnapshotResponse {
  /** Latest reading per requested tag ID; tags without a reading are omitted. */
  values: TagValueSnapshot
  mode: TagValueMode
  timestamp: string
  /** Connections that could not be read (PLC offline, project state, ...). */
  errors: Array<{ datasourceId: string; message: string }>
}
