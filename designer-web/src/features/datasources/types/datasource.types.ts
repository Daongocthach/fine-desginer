/**
 * A global connection (OPC UA, simulator...). It is not owned by a project;
 * projects create their own tags on it.
 */
export interface Datasource {
  id: string
  externalId: string
  name: string
  type: string
  status?: string | null
  config?: Record<string, unknown> | null
  createdAt?: string
  updatedAt?: string
  /** From `/datasources`: all tags. From `/projects/:id/datasources`: that project's tags only. */
  _count?: { tags: number }
  /** Number of projects with tags on this connection (only from `/datasources`). */
  projectCount?: number
}

export interface DatasourcePayload {
  externalId: string
  name: string
  type: string
  config?: Record<string, unknown>
}

export type DatasourceUpdatePayload = Partial<DatasourcePayload>

/** What deleting a connection removes, grouped by project. */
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

/** Response of `POST /datasources/:id/test-connection`. */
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
  truncated: boolean
  nodes: OpcUaBrowseNode[]
}

export interface BrowseOpcUaOptions {
  nodeId?: string
  recursive?: boolean
}
