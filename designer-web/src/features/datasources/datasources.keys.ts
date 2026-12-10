/** Every key includes the project: connections of one project are never cached under another. */
export const datasourceKeys = {
  all: ['datasources'] as const,
  project: (projectId: string) => [...datasourceKeys.all, 'project', projectId] as const,
  list: (projectId: string) => [...datasourceKeys.project(projectId), 'list'] as const,
  usage: (projectId: string, id: string) => [...datasourceKeys.project(projectId), 'usage', id] as const,
  statuses: (projectId: string) => [...datasourceKeys.project(projectId), 'statuses'] as const,
  statusesOf: (projectId: string, sortedIds: readonly string[]) =>
    [...datasourceKeys.statuses(projectId), ...sortedIds] as const,
  /** OPC UA address space of one connection; `nodeId` is empty for the Objects root. */
  browseAll: (projectId: string, id: string) => [...datasourceKeys.project(projectId), 'browse', id] as const,
  browse: (projectId: string, id: string, nodeId: string) =>
    [...datasourceKeys.browseAll(projectId, id), nodeId] as const,
  browseSearch: (projectId: string, id: string, query: string, fresherThan: number) =>
    [...datasourceKeys.browseAll(projectId, id), 'search', query, fresherThan] as const,
  /** Last explicit Modbus test of a connection (set by the test mutation, never fetched). */
  modbusTest: (projectId: string, id: string) => [...datasourceKeys.project(projectId), 'modbus-test', id] as const,
  /** Live values of browsed OPC UA nodes; `nodeKey` identifies the node set. */
  nodeValues: (projectId: string, id: string, nodeKey: string) =>
    [...datasourceKeys.project(projectId), 'node-values', id, nodeKey] as const,
}
