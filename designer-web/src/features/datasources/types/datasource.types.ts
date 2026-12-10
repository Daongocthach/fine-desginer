/**
 * A connection (OPC UA, simulator...) owned by one project. Only that project
 * sees it and may create tags on it.
 */
export interface Datasource {
  id: string
  /** Owning project. */
  projectId: string
  externalId: string
  name: string
  type: string
  status?: string | null
  config?: Record<string, unknown> | null
  createdAt?: string
  updatedAt?: string
  /** Tags of the project created on this connection. */
  _count?: { tags: number }
}

export interface DatasourcePayload {
  externalId: string
  name: string
  type: string
  config?: Record<string, unknown>
}

export type DatasourceUpdatePayload = Partial<DatasourcePayload>

/** What deleting a connection removes (only its own project). */
export interface DatasourceUsage {
  datasourceId: string
  name: string
  tagCount: number
  bindingCount: number
  projects: Array<{
    id: string
    name: string
    /** Project status, e.g. RUNNING or STOPPED. A RUNNING project blocks the delete. */
    status: string
    /** Published projects are only deleted with `force`. */
    published: boolean
    tagCount: number
    bindingCount: number
  }>
}

/** Response of `POST /projects/:projectId/datasources/:id/test-connection`. */
export interface ConnectionTestResult {
  connected: boolean
  /** False when the server cannot test this protocol yet. */
  supported: boolean
  message: string
}

/**
 * Result of the connection test that follows a successful create. The
 * connection exists in every case; only `failed` means the test itself errored.
 */
export type ConnectionTestOutcome =
  | { kind: 'connected' }
  | { kind: 'unsupported' }
  | { kind: 'unreachable'; message: string }
  | { kind: 'failed'; message: string }

export interface CreatedDatasourceResult {
  datasource: Datasource
  test: ConnectionTestOutcome
}

export interface OpcUaBrowseNode {
  nodeId: string
  browseName: string
  displayName: string
  nodeClass: string
  dataType?: string | null
  dataTypeNodeId?: string | null
  accessLevel?: number | null
  readable?: boolean
  writable?: boolean
  hasChildren?: boolean
  path?: string[]
}

export interface OpcUaBrowseResult {
  datasourceId: string
  nodeId: string
  parentNodeId: string
  recursive: boolean
  /** The parent has more children than the server lists. */
  truncated: boolean
  nodes: OpcUaBrowseNode[]
  /** Direct children of the parent over all pages. */
  total: number
  offset: number
  /** `cursor` of the next page, or null on the last page. */
  nextCursor: number | null
  loadedAt?: number
}

export interface BrowseOpcUaOptions {
  nodeId?: string
  recursive?: boolean
  /** Offset of the first child (from `nextCursor`). */
  cursor?: number
  limit?: number
  /** Re-browse the server when its cached child list is older (epoch ms). */
  fresherThan?: number
  /** Case-insensitive substring search across displayName, browseName, and nodeId. */
  search?: string
}

/** Current value of one OPC UA node, as returned by the connection. */
export interface OpcUaNodeValue {
  nodeId: string
  value: unknown
  /** OPC UA status code name, e.g. `Good`, `BadNodeIdUnknown`. */
  quality: string
  timestamp: string
}

/** Response of `POST /datasources/:id/read`. */
export interface OpcUaReadNodesResult {
  datasourceId: string
  readAt: string
  values: OpcUaNodeValue[]
}
