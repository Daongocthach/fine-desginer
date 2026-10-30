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
    const config = datasource.config ?? {}
    return {
      protocol: connectionProtocol(datasource) ?? protocol,
      name: datasource.name,
      endpoint: connectionEndpoint(datasource) ?? '',
      username: typeof config.username === 'string' ? config.username : '',
      // Secrets are never returned; an empty field keeps the stored one.
      password: '',
      qos: config.qos === 1 || config.qos === '1' ? '1' : '0',
      ...mqttExtrasOf(config),
    }
  }
  return {
    protocol,
    name: CONNECTION_PROTOCOLS[protocol].name,
    endpoint: CONNECTION_PROTOCOLS[protocol].endpoint,
    username: '',
    password: '',
    qos: '0',
    clientId: '',
    persistentSession: false,
    willTopic: '',
    willPayload: 'offline',
    willRetain: false,
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

/** Client ID, session and Last Will of a stored MQTT config. */
function mqttExtrasOf(config: Record<string, unknown>) {
  const will = record(config.will)
  return {
    clientId: typeof config.clientId === 'string' ? config.clientId : '',
    persistentSession: config.cleanSession === false,
    willTopic: typeof will.topic === 'string' ? will.topic : '',
    willPayload: typeof will.payload === 'string' ? will.payload : 'offline',
    willRetain: will.retain === true,
  }
}

/**
 * Broker settings of an MQTT connection; the password only when one was
 * typed. The other fields are always sent, so cleared ones are removed.
 */
function mqttConfig(values: ConnectionFormValues): Record<string, unknown> {
  const { username, password, qos, clientId, persistentSession, willTopic, willPayload, willRetain } = values
  const topic = willTopic?.trim() ?? ''
  return {
    username: username?.trim() ?? '',
    ...(password ? { password } : {}),
    qos: Number(qos),
    clientId: clientId?.trim() ?? '',
    cleanSession: !persistentSession,
    will: topic ? { topic, payload: willPayload, retain: willRetain } : null,
  }
}

/** New connections get a generated external ID; OPC UA ones use anonymous access without security. */
export function toCreateDatasourcePayload(values: ConnectionFormValues, now: number = Date.now()): DatasourcePayload {
  const { protocol, name, endpoint } = values
  return {
    name,
    externalId: `${protocol.toLowerCase()}-${now}`,
    type: protocol,
    config: {
      endpoint,
      ...(protocol === 'OPC_UA' ? OPC_UA_DEFAULT_SECURITY : {}),
      ...(protocol === 'MQTT' ? mqttConfig(values) : {}),
    },
  }
}

/** The protocol cannot change. The server keeps other config fields while the endpoint stays the same. */
export function toUpdateDatasourcePayload(values: ConnectionFormValues): DatasourceUpdatePayload {
  const { protocol, name, endpoint } = values
  return { name, config: { endpoint, ...(protocol === 'MQTT' ? mqttConfig(values) : {}) } }
}
