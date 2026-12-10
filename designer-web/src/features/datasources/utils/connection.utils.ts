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

/** Labels of connection types that have no entry in CONNECTION_PROTOCOLS. */
const OTHER_TYPE_LABELS: Record<string, string> = {
  MODBUS_TCP: 'Modbus TCP',
  MODBUS_RTU: 'Modbus RTU',
  HTTP_API: 'HTTP API',
  MYSQL: 'MySQL',
  POSTGRES: 'PostgreSQL',
  POSTGRESQL: 'PostgreSQL',
  MSSQL: 'SQL Server',
  SIMULATOR: 'Simulator',
}

/** Short protocol name of a connection type, e.g. `MODBUS_RTU` → `Modbus RTU`. */
export function protocolLabel(type: string): string {
  const protocol = type.toUpperCase()
  if (OTHER_TYPE_LABELS[protocol]) return OTHER_TYPE_LABELS[protocol]
  return isConnectionProtocol(protocol) ? CONNECTION_PROTOCOLS[protocol].label : type.replace(/_/g, ' ')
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
