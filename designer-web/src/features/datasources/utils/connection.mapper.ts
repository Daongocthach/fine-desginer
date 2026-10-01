import { CONNECTION_PROTOCOLS, OPC_UA_DEFAULT_SECURITY, type ConnectionProtocol } from '../constants'
import type { ConnectionFormValues } from '../schemas'
import type { Datasource, DatasourcePayload, DatasourceUpdatePayload } from '../types'
import { connectionEndpoint, connectionProtocol } from './connection.utils'

/** Form values for editing `datasource`, or the protocol defaults for a new connection. */
export function toConnectionFormValues(
  datasource: Datasource | null | undefined,
  protocol: ConnectionProtocol,
): ConnectionFormValues {
  if (datasource) {
    return {
      protocol: connectionProtocol(datasource) ?? protocol,
      name: datasource.name,
      endpoint: connectionEndpoint(datasource) ?? '',
    }
  }
  return { protocol, name: CONNECTION_PROTOCOLS[protocol].name, endpoint: CONNECTION_PROTOCOLS[protocol].endpoint }
}

/** New connections get a generated external ID; OPC UA ones use anonymous access without security. */
export function toCreateDatasourcePayload(
  { protocol, name, endpoint }: ConnectionFormValues,
  now: number = Date.now(),
): DatasourcePayload {
  return {
    name,
    externalId: `${protocol.toLowerCase()}-${now}`,
    type: protocol,
    config: { endpoint, ...(protocol === 'OPC_UA' ? OPC_UA_DEFAULT_SECURITY : {}) },
  }
}

/** The protocol cannot change. The server keeps other config fields while the endpoint stays the same. */
export function toUpdateDatasourcePayload({ name, endpoint }: ConnectionFormValues): DatasourceUpdatePayload {
  return { name, config: { endpoint } }
}
