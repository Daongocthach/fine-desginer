export const datasourceKeys = {
  all: ['datasources'] as const,
  list: () => [...datasourceKeys.all, 'list'] as const,
  project: (projectId: string) => [...datasourceKeys.all, 'project', projectId] as const,
  usage: (id: string) => [...datasourceKeys.all, 'usage', id] as const,
  statuses: () => [...datasourceKeys.all, 'statuses'] as const,
  statusesOf: (sortedIds: readonly string[]) => [...datasourceKeys.statuses(), ...sortedIds] as const,
  /** OPC UA address space of one connection; `nodeId` is empty for the Objects root. */
  browseAll: (id: string) => [...datasourceKeys.all, 'browse', id] as const,
  browse: (id: string, nodeId: string) => [...datasourceKeys.browseAll(id), nodeId] as const,
  /** Live values of browsed OPC UA nodes; `nodeKey` identifies the node set. */
  nodeValues: (id: string, nodeKey: string) => [...datasourceKeys.all, 'node-values', id, nodeKey] as const,
}
