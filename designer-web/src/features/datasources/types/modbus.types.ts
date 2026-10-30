import type {
  ModbusArea,
  ModbusByteOrder,
  ModbusDataType,
  ModbusParity,
  ModbusTransport,
} from '../constants/modbus.constants'

/**
 * Settings of a Modbus connection as the UI reads them. TCP and RTU over TCP
 * use host + port; RTU and ASCII use the serial port and its line settings.
 * Fields of the other transport hold their defaults.
 */
export interface ModbusConnectionConfig {
  configVersion: number
  transport: ModbusTransport
  host: string
  port: number
  path: string
  baudRate: number
  dataBits: number
  parity: ModbusParity
  stopBits: number
  unitId: number
  timeoutMs: number
  pollIntervalMs: number
}

/** `Tag.config.modbus`: decoding only; address and type live in the tag columns. */
export interface ModbusTagDecoding {
  configVersion?: number
  byteOrder: ModbusByteOrder
  scale: number
  valueOffset: number
}

/** Stable error codes of Modbus operations (translated by the UI). */
export type ModbusErrorCode =
  | 'TIMEOUT'
  | 'CONNECTION_REFUSED'
  | 'HOST_UNREACHABLE'
  | 'CONNECTION_CLOSED'
  | 'INVALID_RESPONSE'
  | 'MODBUS_EXCEPTION'
  | 'CONFIG_ERROR'
  | 'HOST_NOT_ALLOWED'
  | 'PORT_NOT_ALLOWED'
  | 'PORT_NOT_FOUND'
  | 'PORT_BUSY'
  | 'BUSY'
  | 'NETWORK_ERROR'

export type ModbusTestStatus = 'READ_OK' | 'TCP_OK' | ModbusErrorCode

export interface ModbusReadRange {
  area: ModbusArea
  offset: number
  quantity?: number
}

export interface ModbusProbeTarget extends Required<ModbusReadRange> {
  source: 'TAG' | 'ADDRESS'
  tagId?: string
  tagName?: string
}

/** Body of `POST .../test-connection` for Modbus. */
export interface ModbusTestRequest {
  tagId?: string
  probe?: ModbusReadRange
}

/** Response of `POST .../test-connection` for a Modbus connection. */
export interface ModbusTestResult {
  datasourceId: string
  name: string
  type: 'MODBUS_TCP' | 'MODBUS_RTU'
  supported: true
  /** TCP opened; does not mean registers could be read. */
  connected: boolean
  status: ModbusTestStatus
  errorCode?: ModbusErrorCode
  exceptionCode?: number
  exceptionName?: string
  errorField?: string
  tagCount: number
  checkedAt: string
  latencyMs: number
  message: string
  modbus: {
    endpointKey: string | null
    tcp: { ok: boolean; latencyMs?: number }
    probe: ModbusProbeTarget | null
    read?: {
      ok: boolean
      latencyMs: number
      registers?: number[]
      bits?: boolean[]
      value?: number | boolean | null
      quality?: string
    }
  }
}

/** Body of `POST .../modbus/read`. */
export interface ModbusReadRequest extends ModbusReadRange {
  dataType?: ModbusDataType
  byteOrder?: ModbusByteOrder
  scale?: number
  valueOffset?: number
}

export interface ModbusReadResult {
  datasourceId: string
  status: 'OK' | ModbusErrorCode
  errorCode?: ModbusErrorCode
  exceptionCode?: number
  exceptionName?: string
  area: ModbusArea
  offset: number
  quantity: number
  registers?: number[]
  bits?: boolean[]
  decoded?: { rawValue: number | boolean | null; value: number | boolean | null; quality: string }
  quality: string
  /** When the backend received the data, ISO 8601. */
  timestamp: string
  latencyMs: number
}

export interface ModbusWriteRequest {
  area: 'CO' | 'HR'
  offset: number
  dataType: ModbusDataType
  byteOrder: ModbusByteOrder
  value: string | number | boolean
}
export interface ModbusWriteResult {
  datasourceId: string
  status: 'OK'
  writtenAt: number
  latencyMs: number
}
