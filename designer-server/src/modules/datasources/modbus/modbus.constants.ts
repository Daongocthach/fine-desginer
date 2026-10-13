/**
 * Modbus TCP limits and defaults. The frontend mirrors these values in
 * designer-web/src/features/datasources/constants/modbus.constants.ts; keep
 * both in sync.
 */

export const MODBUS_TCP_TYPE = 'MODBUS_TCP';

/** Version of the stored connection config (Datasource.config). */
export const MODBUS_CONFIG_VERSION = 1;
/** Version of the stored decoding config (Tag.config.modbus). */
export const MODBUS_TAG_CONFIG_VERSION = 1;

export const MODBUS_PORT = { default: 502, min: 1, max: 65_535 } as const;
/**
 * Unit identifier. Modbus TCP devices differ (1, 255 or "ignored" are all
 * common), so the default is only a starting point the user must confirm.
 */
export const MODBUS_UNIT_ID = { default: 1, min: 0, max: 255 } as const;
/** Response timeout of one request, ms. */
export const MODBUS_TIMEOUT_MS = {
  default: 3_000,
  min: 500,
  max: 30_000,
} as const;
/**
 * Poll interval of watched tags, ms. The collector ticks every second, so
 * faster values could not be honoured.
 */
export const MODBUS_POLL_INTERVAL_MS = {
  default: 1_000,
  min: 1_000,
  max: 60_000,
} as const;

/** Highest zero-based protocol address. */
export const MODBUS_MAX_ADDRESS = 65_535;

/** Protocol limits per request (Modbus Application Protocol V1.1b3). */
export const MODBUS_PROTOCOL_MAX_REGISTERS = 125;
export const MODBUS_PROTOCOL_MAX_BITS = 2_000;
/** Application limits of one manual read (register reader, preview). */
export const MODBUS_READ_MAX_REGISTERS = 125;
export const MODBUS_READ_MAX_BITS = 256;

/** Requests waiting on one pooled connection before new ones are refused. */
export const MODBUS_MAX_QUEUED_REQUESTS = 32;
/** Reconnect backoff after a failed connect: base * 2^failures, capped. */
export const MODBUS_RECONNECT_BASE_MS = 1_000;
export const MODBUS_RECONNECT_MAX_MS = 30_000;
/** Pooled connections nobody used for this long are closed. */
export const MODBUS_IDLE_CLOSE_MS = 5 * 60_000;
/** A datasource is tested at most this often (per API instance). */
export const MODBUS_TEST_MIN_INTERVAL_MS = 1_000;

export const MODBUS_AREAS = ['CO', 'DI', 'HR', 'IR'] as const;
export type ModbusArea = (typeof MODBUS_AREAS)[number];

/**
 * Tag access. Only coils (CO) and holding registers (HR) can be written;
 * discrete inputs and input registers are read-only by the protocol.
 */
export const MODBUS_TAG_ACCESS = ['READ', 'READ_WRITE', 'WRITE'] as const;
export type ModbusTagAccess = (typeof MODBUS_TAG_ACCESS)[number];
export const MODBUS_WRITABLE_AREAS: readonly ModbusArea[] = ['CO', 'HR'];

export const MODBUS_DATA_TYPES = [
  'BOOL',
  'INT16',
  'UINT16',
  'INT32',
  'UINT32',
  'FLOAT32',
  'STRING',
] as const;
export type ModbusDataType = (typeof MODBUS_DATA_TYPES)[number];

/**
 * Byte order of a value, written as the order of its bytes A (most
 * significant) .. D. 16-bit values only use ABCD (AB) or BADC (BA).
 */
export const MODBUS_BYTE_ORDERS = ['ABCD', 'CDAB', 'BADC', 'DCBA'] as const;
export type ModbusByteOrder = (typeof MODBUS_BYTE_ORDERS)[number];
export const MODBUS_16BIT_BYTE_ORDERS: readonly ModbusByteOrder[] = [
  'ABCD',
  'BADC',
];

/** Qualities written for Modbus tags. */
export const MODBUS_QUALITY = {
  good: 'GOOD',
  /** Last good value, kept while the PLC cannot be read. */
  lastKnown: 'UNCERTAIN_LAST_KNOWN_VALUE',
  noCommunication: 'BAD_NO_COMMUNICATION',
  timeout: 'BAD_TIMEOUT',
  badAddress: 'BAD_ADDRESS',
  badFunction: 'BAD_FUNCTION',
  deviceFailure: 'BAD_DEVICE_FAILURE',
  invalidValue: 'BAD_INVALID_VALUE',
  configError: 'BAD_CONFIG',
} as const;
