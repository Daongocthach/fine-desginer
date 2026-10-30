import {
  MODBUS_16BIT_BYTE_ORDERS,
  MODBUS_AREAS,
  MODBUS_BAUD_RATE_DEFAULT,
  MODBUS_BAUD_RATES,
  MODBUS_BYTE_ORDERS,
  MODBUS_DATA_BITS,
  MODBUS_DATA_TYPES,
  MODBUS_PARITIES,
  MODBUS_POLL_INTERVAL_MS,
  MODBUS_PORT,
  MODBUS_REGISTER_TYPES,
  MODBUS_RTU_UNIT_ID,
  MODBUS_STOP_BITS,
  MODBUS_TEST_RESULT_TTL_MS,
  MODBUS_TIMEOUT_MS,
  MODBUS_UNIT_ID,
  MODBUS_TRANSPORTS,
  MODBUS_TYPES,
  MODBUS_WRITABLE_AREAS,
  type ModbusArea,
  type ModbusByteOrder,
  type ModbusDataType,
  type ModbusParity,
  type ModbusRegisterType,
  type ModbusTransport,
} from '../constants/modbus.constants'
import type { Datasource } from '../types/datasource.types'
import type { ModbusConnectionConfig, ModbusTagDecoding, ModbusTestResult } from '../types/modbus.types'

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/

/** Dotted-quad IPv4 without leading zeros, e.g. 192.168.1.10 (same rule as the server). */
export function isIpv4(value: string): boolean {
  return IPV4.test(value.trim())
}

export function isModbusDatasource(datasource: Pick<Datasource, 'type'>): boolean {
  return MODBUS_TYPES.includes(datasource.type.trim().toUpperCase())
}

/** Serial transports address the device by port path, not host. */
export function isSerialTransport(transport: ModbusTransport): boolean {
  return transport === 'RTU' || transport === 'ASCII'
}

export function isModbusArea(value: unknown): value is ModbusArea {
  return (MODBUS_AREAS as readonly unknown[]).includes(value)
}

export function isModbusDataType(value: unknown): value is ModbusDataType {
  return (MODBUS_DATA_TYPES as readonly unknown[]).includes(value)
}

export function isModbusByteOrder(value: unknown): value is ModbusByteOrder {
  return (MODBUS_BYTE_ORDERS as readonly unknown[]).includes(value)
}

export function isBitArea(area: ModbusArea): boolean {
  return area === 'CO' || area === 'DI'
}

/** Coils and holding registers can be written; DI and IR are read-only. */
export function isWritableArea(area: ModbusArea): boolean {
  return MODBUS_WRITABLE_AREAS.includes(area)
}

/** Registers (or bits) one value occupies. */
export function modbusWidth(dataType: ModbusDataType): number {
  return dataType === 'INT32' || dataType === 'UINT32' || dataType === 'FLOAT32' ? 2 : 1
}

/** Types a tag of the area may use: coils and discrete inputs are BOOL only. */
export function dataTypesForArea(area: ModbusArea): readonly ModbusDataType[] {
  return isBitArea(area) ? ['BOOL'] : MODBUS_REGISTER_TYPES
}

/** Byte orders that apply to a type (none for BOOL, AB/BA for 16-bit values). */
export function byteOrdersFor(dataType: ModbusDataType): readonly ModbusByteOrder[] {
  if (dataType === 'BOOL') return []
  return modbusWidth(dataType) === 2 ? MODBUS_BYTE_ORDERS : MODBUS_16BIT_BYTE_ORDERS
}

function integerOr(value: unknown, fallback: number): number {
  const number = typeof value === 'string' && value.trim() ? Number(value) : value
  return typeof number === 'number' && Number.isInteger(number) ? number : fallback
}

/** Host and port of a legacy endpoint such as `tcp://192.168.1.10:502`. */
function parseLegacyEndpoint(value: unknown): { host?: string; port?: number } {
  if (typeof value !== 'string' || !value.trim()) return {}
  const text = /^[a-z][a-z0-9+.-]*:\/\//i.test(value.trim()) ? value.trim() : `tcp://${value.trim()}`
  try {
    const url = new URL(text)
    return { host: url.hostname || undefined, port: url.port ? Number(url.port) : undefined }
  } catch {
    return {}
  }
}

function oneOf<T extends string | number>(value: unknown, allowed: readonly T[], fallback: T): T {
  const candidate = typeof fallback === 'number' && typeof value === 'string' ? Number(value) : value
  return (allowed as readonly unknown[]).includes(candidate) ? (candidate as T) : fallback
}

/**
 * Settings of a Modbus connection as the form shows them. Reads the current
 * config and the legacy `endpoint` form; missing values use the defaults. A
 * config without `transport` is Modbus TCP.
 */
export function modbusConfigOf(datasource: Pick<Datasource, 'config'> | null | undefined): ModbusConnectionConfig {
  const config = datasource?.config ?? {}
  const legacy = parseLegacyEndpoint(config.endpoint ?? config.url)
  const host = typeof config.host === 'string' ? config.host.trim() : (legacy.host ?? '')
  const transport = oneOf<ModbusTransport>(
    typeof config.transport === 'string' ? config.transport.toUpperCase() : undefined,
    MODBUS_TRANSPORTS,
    'TCP',
  )
  const unitRange = transport === 'TCP' ? MODBUS_UNIT_ID : MODBUS_RTU_UNIT_ID
  return {
    configVersion: integerOr(config.configVersion, 1),
    transport,
    host,
    port: integerOr(config.port ?? legacy.port, MODBUS_PORT.default),
    path: typeof config.path === 'string' ? config.path.trim() : '',
    baudRate: oneOf(config.baudRate, MODBUS_BAUD_RATES, MODBUS_BAUD_RATE_DEFAULT),
    dataBits: oneOf(config.dataBits, MODBUS_DATA_BITS, transport === 'ASCII' ? 7 : 8),
    parity: oneOf<ModbusParity>(config.parity, MODBUS_PARITIES, 'none'),
    stopBits: oneOf(config.stopBits, MODBUS_STOP_BITS, 1),
    unitId: integerOr(config.unitId, unitRange.default),
    timeoutMs: integerOr(config.timeoutMs, MODBUS_TIMEOUT_MS.default),
    pollIntervalMs: integerOr(config.pollIntervalMs, MODBUS_POLL_INTERVAL_MS.default),
  }
}

/** Whether the settings name a device: a valid host, or a serial port. */
export function hasModbusAddress(config: Pick<ModbusConnectionConfig, 'transport' | 'host' | 'path'>): boolean {
  return isSerialTransport(config.transport) ? config.path !== '' : isIpv4(config.host)
}

/** `host:port` or the serial port shown for a connection, or empty when it has none yet. */
export function modbusEndpointLabel(datasource: Pick<Datasource, 'config'>): string {
  const { transport, host, port, path } = modbusConfigOf(datasource)
  if (isSerialTransport(transport)) return path
  return host ? `${host}:${port}` : ''
}

/**
 * Identity used by test results (`modbus.endpointKey`), as the server writes
 * it: host:port/unit, or path/unit for a serial port.
 */
export function modbusEndpointKey(
  config: Pick<ModbusConnectionConfig, 'transport' | 'host' | 'port' | 'path' | 'unitId'>,
): string {
  return isSerialTransport(config.transport)
    ? `${config.path}/${config.unitId}`
    : `${config.host}:${config.port}/${config.unitId}`
}

/**
 * Identity of the device across connections, for duplicate checks: devices
 * on one serial port or gateway differ by unit.
 */
export function modbusDeviceKey(
  config: Pick<ModbusConnectionConfig, 'transport' | 'host' | 'port' | 'path' | 'unitId'>,
): string {
  const scope = isSerialTransport(config.transport) ? 'serial' : config.transport
  return `${scope}:${modbusEndpointKey(config)}`
}

export function formatModbusAddress(area: ModbusArea, offset: number): string {
  return `${area}:${offset}`
}

export function parseModbusAddress(value: string): { area: ModbusArea; offset: number } | null {
  const match = /^\s*([A-Za-z]{2})\s*:\s*(\d{1,5})\s*$/.exec(value)
  const area = match?.[1].toUpperCase()
  if (!match || !isModbusArea(area)) return null
  const offset = Number(match[2])
  return offset <= 65_535 ? { area, offset } : null
}

/** "HR 100" or, for a 32-bit value, "HR 100–101". */
export function modbusRangeLabel(area: ModbusArea, offset: number, dataType: ModbusDataType): string {
  const width = modbusWidth(dataType)
  return width === 1 ? `${area} ${offset}` : `${area} ${offset}–${offset + width - 1}`
}

/** Decoding stored on a tag, with the defaults for missing fields. */
export function modbusTagDecoding(config: Record<string, unknown> | null | undefined): ModbusTagDecoding {
  const raw = config?.modbus
  const modbus = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const scale = typeof modbus.scale === 'number' && Number.isFinite(modbus.scale) ? modbus.scale : 1
  const valueOffset =
    typeof modbus.valueOffset === 'number' && Number.isFinite(modbus.valueOffset) ? modbus.valueOffset : 0
  return {
    byteOrder: isModbusByteOrder(modbus.byteOrder) ? modbus.byteOrder : 'ABCD',
    scale,
    valueOffset,
  }
}

/** Big-endian bytes of the first `count` words, reordered as `order` describes. */
function orderedBytes(words: readonly number[], count: number, order: ModbusByteOrder): number[] {
  const bytes: number[] = []
  for (let index = 0; index < count; index += 1) bytes.push((words[index] >> 8) & 0xff, words[index] & 0xff)
  if (count === 1) return order === 'BADC' || order === 'DCBA' ? [bytes[1], bytes[0]] : bytes
  const [b0, b1, b2, b3] = bytes
  switch (order) {
    case 'ABCD':
      return [b0, b1, b2, b3]
    case 'CDAB':
      return [b2, b3, b0, b1]
    case 'BADC':
      return [b1, b0, b3, b2]
    case 'DCBA':
      return [b3, b2, b1, b0]
  }
}

/**
 * Same decoding as the server (modbus-decoder.ts): raw value of 1 or 2
 * registers. FLOAT32 is rounded to the 7 significant digits it carries.
 */
export function decodeModbusRegisters(
  words: readonly number[],
  dataType: ModbusRegisterType,
  order: ModbusByteOrder = 'ABCD',
): number | string {
  const width = modbusWidth(dataType)
  if (
    words.length < width ||
    words.slice(0, width).some((word) => !Number.isInteger(word) || word < 0 || word > 0xffff)
  )
    return Number.NaN
  const view = new DataView(Uint8Array.from(orderedBytes(words, width, order)).buffer)
  switch (dataType) {
    case 'INT16':
      return view.getInt16(0)
    case 'UINT16':
      return view.getUint16(0)
    case 'INT32':
      return view.getInt32(0)
    case 'UINT32':
      return view.getUint32(0)
    case 'FLOAT32': {
      const value = view.getFloat32(0)
      return Number.isFinite(value) ? Number(value.toPrecision(7)) : value
    }
    case 'STRING': {
      const bytes = orderedBytes(words, width, order)
      return String.fromCharCode(...bytes).replace(/\0+$/, '')
    }
  }
}

/** raw * scale + offset, rounded to 12 significant digits like the server. */
export function scaleModbusValue(raw: number, scale = 1, offset = 0): number {
  if (scale === 1 && offset === 0) return raw
  const value = raw * scale + offset
  return Number.isFinite(value) ? Number(value.toPrecision(12)) : value
}

/** Status of a connection as the UI shows it. */
export type ModbusStatusKind =
  'untested' | 'testing' | 'stale' | 'readOk' | 'tcpOnly' | 'exception' | 'timeout' | 'refused' | 'config' | 'error'

export function modbusStatusKind(
  result: Pick<ModbusTestResult, 'status'>,
): Exclude<ModbusStatusKind, 'untested' | 'testing' | 'stale'> {
  switch (result.status) {
    case 'READ_OK':
      return 'readOk'
    case 'TCP_OK':
      return 'tcpOnly'
    case 'MODBUS_EXCEPTION':
      return 'exception'
    case 'TIMEOUT':
      return 'timeout'
    case 'CONNECTION_REFUSED':
      return 'refused'
    case 'CONFIG_ERROR':
    case 'HOST_NOT_ALLOWED':
    case 'PORT_NOT_ALLOWED':
      return 'config'
    default:
      return 'error'
  }
}

/**
 * A test result that still describes the connection: tested with the current
 * host/port/unit and recently enough. Anything else must not be shown as the
 * current state (it is "checked at …" or untested).
 */
export function currentModbusTest(
  result: ModbusTestResult | undefined,
  datasource: Pick<Datasource, 'config'>,
  now = Date.now(),
): { result: ModbusTestResult; fresh: boolean } | null {
  if (!result) return null
  const config = modbusConfigOf(datasource)
  // A config error has no endpoint key; it is obsolete once the address is valid.
  const key = result.modbus.endpointKey
  if (key === null ? hasModbusAddress(config) : key !== modbusEndpointKey(config)) return null
  return { result, fresh: now - Date.parse(result.checkedAt) <= MODBUS_TEST_RESULT_TTL_MS }
}

/** Suggested tag name for an address, e.g. HR_100. */
export function suggestedModbusTagName(area: ModbusArea, offset: number): string {
  return `${area}_${offset}`
}

/** One value the register reader can turn into a tag. */
export interface ModbusRangeRow {
  offset: number
  /** Registers (HR/IR) or the bit (CO/DI) the value is made of. */
  words: number[]
  bit?: boolean
  dataType: ModbusDataType
  /** Decoded value, null when it cannot be decoded (e.g. NaN float). */
  value: number | boolean | string | null
  /** The last register of a 32-bit value is outside the read range. */
  incomplete: boolean
}

/**
 * Splits a raw read into values of `dataType`. 32-bit types take two
 * consecutive registers per value (offset, offset + 2, …), so one word is
 * never turned into a 32-bit tag on its own.
 */
export function modbusRangeRows(
  read: { area: ModbusArea; offset: number; registers?: number[]; bits?: boolean[] },
  dataType: ModbusDataType,
  byteOrder: ModbusByteOrder,
): ModbusRangeRow[] {
  if (isBitArea(read.area))
    return (read.bits ?? []).map((bit, index) => ({
      offset: read.offset + index,
      words: [],
      bit,
      dataType: 'BOOL',
      value: bit,
      incomplete: false,
    }))
  if (dataType === 'BOOL') return []
  const registers = read.registers ?? []
  const width = modbusWidth(dataType)
  const rows: ModbusRangeRow[] = []
  for (let index = 0; index < registers.length; index += width) {
    const words = registers.slice(index, index + width)
    const incomplete = words.length < width
    const decoded = incomplete ? null : decodeModbusRegisters(words, dataType, byteOrder)
    const value =
      decoded === null
        ? null
        : typeof decoded === 'number'
          ? Number.isNaN(decoded) || !Number.isFinite(decoded)
            ? null
            : decoded
          : decoded
    rows.push({
      offset: read.offset + index,
      words,
      dataType,
      value,
      incomplete,
    })
  }
  return rows
}

/** Register word as 0x1234. */
export function formatHexWord(word: number): string {
  return `0x${word.toString(16).toUpperCase().padStart(4, '0')}`
}
