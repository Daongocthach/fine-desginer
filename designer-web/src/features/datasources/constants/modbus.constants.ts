/**
 * Modbus TCP limits and defaults. Mirrors
 * designer-server/src/modules/datasources/modbus/modbus.constants.ts; the
 * server validates the same rules.
 */
export const MODBUS_TCP = 'MODBUS_TCP' as const
/** Modbus RTU/ASCII on a serial port, or RTU frames through a TCP gateway. */
export const MODBUS_RTU = 'MODBUS_RTU' as const
export const MODBUS_TYPES: readonly string[] = [MODBUS_TCP, MODBUS_RTU]

/**
 * How the server reaches the device. TCP is a MODBUS_TCP connection; the
 * others are MODBUS_RTU connections.
 */
export const MODBUS_TRANSPORTS = ['TCP', 'RTU', 'ASCII', 'RTU_OVER_TCP'] as const
export type ModbusTransport = (typeof MODBUS_TRANSPORTS)[number]

export const MODBUS_BAUD_RATES = [1_200, 2_400, 4_800, 9_600, 19_200, 38_400, 57_600, 115_200] as const
export const MODBUS_BAUD_RATE_DEFAULT = 9_600
export const MODBUS_DATA_BITS = [7, 8] as const
export const MODBUS_PARITIES = ['none', 'even', 'odd'] as const
export type ModbusParity = (typeof MODBUS_PARITIES)[number]
export const MODBUS_STOP_BITS = [1, 2] as const
/** Serial devices are addressed 1..247; 0 is broadcast and never answers. */
export const MODBUS_RTU_UNIT_ID = { default: 1, min: 1, max: 247 } as const
/** Serial port paths the server accepts: /dev/ttyUSB0, /dev/serial/by-id/..., COM3. */
export const MODBUS_SERIAL_PATH_PATTERN = /^(\/dev\/[A-Za-z0-9._\-/:]{1,200}|COM[1-9]\d{0,2})$/

export const MODBUS_CONFIG_VERSION = 1
export const MODBUS_TAG_CONFIG_VERSION = 1

export const MODBUS_PORT = { default: 502, min: 1, max: 65_535 } as const
/** No default is right for every device; 1 is only a starting point. */
export const MODBUS_UNIT_ID = { default: 1, min: 0, max: 255 } as const
export const MODBUS_TIMEOUT_MS = { default: 3_000, min: 500, max: 30_000 } as const
/** The server collects values once per second, so faster intervals are not offered. */
export const MODBUS_POLL_INTERVAL_MS = { default: 1_000, min: 1_000, max: 60_000 } as const

export const MODBUS_MAX_ADDRESS = 65_535
/** One manual read (register reader, preview). */
export const MODBUS_READ_MAX_REGISTERS = 125
export const MODBUS_READ_MAX_BITS = 256
/** Tags created by one bulk request (POST /tags/bulk). */
export const MODBUS_BULK_MAX_TAGS = 500

export const MODBUS_AREAS = ['CO', 'DI', 'HR', 'IR'] as const
export type ModbusArea = (typeof MODBUS_AREAS)[number]

/** Areas a tag can write; discrete inputs and input registers are read-only. */
export const MODBUS_WRITABLE_AREAS: readonly ModbusArea[] = ['CO', 'HR']

export const MODBUS_DATA_TYPES = ['BOOL', 'INT16', 'UINT16', 'INT32', 'UINT32', 'FLOAT32', 'STRING'] as const
export type ModbusDataType = (typeof MODBUS_DATA_TYPES)[number]
export type ModbusRegisterType = Exclude<ModbusDataType, 'BOOL'>
export const MODBUS_REGISTER_TYPES: readonly ModbusRegisterType[] = [
  'INT16',
  'UINT16',
  'INT32',
  'UINT32',
  'FLOAT32',
  'STRING',
]

export const MODBUS_BYTE_ORDERS = ['ABCD', 'CDAB', 'BADC', 'DCBA'] as const
export type ModbusByteOrder = (typeof MODBUS_BYTE_ORDERS)[number]
export const MODBUS_16BIT_BYTE_ORDERS: readonly ModbusByteOrder[] = ['ABCD', 'BADC']

/** A test result is shown as current this long; afterwards it reads "checked at …". */
export const MODBUS_TEST_RESULT_TTL_MS = 2 * 60_000

/** Name of a new connection, suggested in the create form. */
export const MODBUS_DEFAULT_CONNECTION_NAME = 'PLC Modbus TCP'
