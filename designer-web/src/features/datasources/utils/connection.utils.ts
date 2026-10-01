import type { SortOrder } from '@/hooks/useSortState'
import { CONNECTION_PROTOCOL_IDS, CONNECTION_PROTOCOLS, type ConnectionProtocol } from '../constants'
import type { Datasource } from '../types'

export function isConnectionProtocol(value: string): value is ConnectionProtocol {
  return (CONNECTION_PROTOCOL_IDS as readonly string[]).includes(value)
}

/** The protocol of a stored connection, or undefined for types the UI does not know. */
export function connectionProtocol(datasource: Pick<Datasource, 'type'>): ConnectionProtocol | undefined {
  const type = datasource.type.toUpperCase()
  return isConnectionProtocol(type) ? type : undefined
}

export function protocolLabel(type: string): string {
  const protocol = type.toUpperCase()
  return isConnectionProtocol(protocol) ? CONNECTION_PROTOCOLS[protocol].label : type
}

export function connectionEndpoint(datasource: Pick<Datasource, 'config'>): string | undefined {
  const value = datasource.config?.endpoint ?? datasource.config?.endpointUrl ?? datasource.config?.url
  return typeof value === 'string' ? value : undefined
}

export function normalizeConnectionName(value: string): string {
  return value.normalize('NFKC').trim().toLowerCase()
}

/** Compares endpoints the way the server does: case-insensitive host and scheme, no trailing slash. */
export function normalizeEndpoint(value: string): string {
  const endpoint = value.trim()
  try {
    const parsed = new URL(endpoint)
    const pathname = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '')
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${pathname}${parsed.search}${parsed.hash}`
  } catch {
    return endpoint.replace(/\/+$/, '').toLowerCase()
  }
}

export function hasDuplicateName(others: readonly Datasource[], name: string): boolean {
  const normalized = normalizeConnectionName(name)
  return Boolean(normalized) && others.some((item) => normalizeConnectionName(item.name) === normalized)
}

export function hasDuplicateEndpoint(others: readonly Datasource[], endpoint: string): boolean {
  if (!endpoint.trim()) return false
  const normalized = normalizeEndpoint(endpoint)
  return others.some((item) => {
    const configured = connectionEndpoint(item)
    return configured !== undefined && normalizeEndpoint(configured) === normalized
  })
}

export type ConnectionSortField = 'name' | 'type' | 'endpoint' | 'projectCount' | 'tags'

/** Search by name or endpoint, then sort. Returns a new array. */
export function filterAndSortConnections(
  datasources: readonly Datasource[],
  search: string,
  field: ConnectionSortField,
  order: SortOrder,
): Datasource[] {
  const query = search.trim().toLowerCase()
  const result = query
    ? datasources.filter(
        (datasource) =>
          datasource.name.toLowerCase().includes(query) ||
          (connectionEndpoint(datasource) ?? '').toLowerCase().includes(query),
      )
    : [...datasources]

  const compare = (a: Datasource, b: Datasource) => {
    switch (field) {
      case 'type':
        return a.type.localeCompare(b.type)
      case 'projectCount':
        return (a.projectCount ?? 0) - (b.projectCount ?? 0)
      case 'tags':
        return (a._count?.tags ?? 0) - (b._count?.tags ?? 0)
      case 'endpoint':
        return (connectionEndpoint(a) ?? '').localeCompare(connectionEndpoint(b) ?? '')
      default:
        return a.name.localeCompare(b.name)
    }
  }
  return result.sort((a, b) => (order === 'asc' ? compare(a, b) : -compare(a, b)))
}
