import type { Datasource } from './datasource.types'

export type ConnectionProtocol = 'OPC_UA' | 'MODBUS_TCP' | 'TCP_IP' | 'MQTT'

export const CONNECTION_PROTOCOLS: Record<ConnectionProtocol, { label: string; name: string; endpoint: string }> = {
  OPC_UA: { label: 'OPC UA', name: 'OPC UA Simulator', endpoint: 'opc.tcp://localhost:4840/FINE/Simulator' },
  MODBUS_TCP: { label: 'Modbus', name: 'Modbus TCP', endpoint: 'tcp://localhost:502' },
  TCP_IP: { label: 'TCP/IP', name: 'TCP/IP Connection', endpoint: 'tcp://localhost:9000' },
  MQTT: { label: 'MQTT', name: 'MQTT Broker', endpoint: 'mqtt://localhost:1883' },
}

export function connectionEndpoint(datasource: Pick<Datasource, 'config'>): string | undefined {
  const value = datasource.config?.endpoint ?? datasource.config?.endpointUrl ?? datasource.config?.url
  return typeof value === 'string' ? value : undefined
}
