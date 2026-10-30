export const CONNECTION_PROTOCOL_IDS = ['OPC_UA', 'MODBUS_TCP', 'TCP_IP', 'MQTT'] as const

export type ConnectionProtocol = (typeof CONNECTION_PROTOCOL_IDS)[number]

/** Protocol label plus the name and endpoint suggested for a new connection. */
export const CONNECTION_PROTOCOLS: Record<ConnectionProtocol, { label: string; name: string; endpoint: string }> = {
  OPC_UA: { label: 'OPC UA', name: 'OPC UA Simulator', endpoint: 'opc.tcp://localhost:4840/FINE/Simulator' },
  MODBUS_TCP: { label: 'Modbus', name: 'Modbus TCP', endpoint: 'tcp://localhost:502' },
  TCP_IP: { label: 'TCP/IP', name: 'TCP/IP Connection', endpoint: 'tcp://localhost:9000' },
  MQTT: { label: 'MQTT', name: 'MQTT Broker', endpoint: 'mqtt://localhost:1883' },
}

/** OPC UA connections created from the UI use anonymous access without security. */
export const OPC_UA_DEFAULT_SECURITY = {
  securityMode: 'None',
  securityPolicy: 'None',
  authentication: { type: 'anonymous' },
} as const

/** Limits from CreateDatasourceDto on the server. */
export const CONNECTION_NAME_MAX_LENGTH = 150

export const ENDPOINT_PATTERN = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/.+/

/** Refresh of the diagnostics view while it is open. */
export const CONNECTION_DIAGNOSTICS_REFETCH_MS = 5_000

/** Background status polling of the connection list. */
export const CONNECTION_STATUS_REFETCH_MS = 15_000
