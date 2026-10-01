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

/** Changed readings pushed over the WebSocket after a snapshot. */
export interface TagValueDelta {
  /** Only tags whose reading changed; empty for a heartbeat. */
  values: TagValueSnapshot
  timestamp: string
  /** Present when the connection errors changed; replaces the earlier list. */
  errors?: TagValueSnapshotResponse['errors']
}

export interface TagValueSnapshotResponse {
  /** Latest reading per requested tag ID; tags without a reading are omitted. */
  values: TagValueSnapshot
  mode: TagValueMode
  timestamp: string
  /** Connections that could not be read (PLC offline, project state, ...). */
  errors: Array<{ datasourceId: string; message: string }>
}

export interface TagWritePayload {
  tagId: string
  value: number | boolean | string
  consumer?: TagValueConsumer
}

export interface TagWriteResult {
  tagId: string
  /** OPC UA status of the write, e.g. "Good". */
  status: string
  timestamp: string
}
