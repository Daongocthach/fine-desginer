import {
  MODBUS_BAUD_RATE_DEFAULT,
  MODBUS_BAUD_RATES,
  MODBUS_CONFIG_VERSION,
  MODBUS_DATA_BITS,
  MODBUS_PARITIES,
  MODBUS_POLL_INTERVAL_MS,
  MODBUS_PORT,
  MODBUS_RTU_TRANSPORTS,
  MODBUS_RTU_TYPE,
  MODBUS_RTU_UNIT_ID,
  MODBUS_SERIAL_PATH_PATTERN,
  MODBUS_STOP_BITS,
  MODBUS_TIMEOUT_MS,
  MODBUS_UNIT_ID,
  type ModbusParity,
  type ModbusRtuTransport,
} from './modbus.constants';

interface ModbusSettings {
  configVersion: number;
  unitId: number;
  timeoutMs: number;
  pollIntervalMs: number;
}

/**
 * Connection settings of a MODBUS_TCP datasource (no `transport`), or of a
 * MODBUS_RTU datasource reached through a TCP gateway (`RTU_OVER_TCP`), as
 * stored in Datasource.config. `host` + `port` are the only source of the
 * address; the legacy `endpoint` ("tcp://host:port") is read once and not
 * stored again.
 */
export interface ModbusTcpConfig extends ModbusSettings {
  transport?: 'RTU_OVER_TCP';
  host: string;
  port: number;
}

/** Settings of a MODBUS_RTU datasource on a local serial port. */
export interface ModbusSerialConfig extends ModbusSettings {
  transport: Exclude<ModbusRtuTransport, 'RTU_OVER_TCP'>;
  path: string;
  baudRate: number;
  dataBits: number;
  parity: ModbusParity;
  stopBits: number;
}

export type ModbusConnectionConfig = ModbusTcpConfig | ModbusSerialConfig;

type ModbusConfigField = keyof ModbusTcpConfig | keyof ModbusSerialConfig;

export function isSerialConfig(
  config: ModbusConnectionConfig,
): config is ModbusSerialConfig {
  return config.transport === 'RTU' || config.transport === 'ASCII';
}

/** A field of the connection config that is missing or out of range. */
export class ModbusConfigError extends Error {
  constructor(
    readonly field: ModbusConfigField | 'config',
    message: string,
  ) {
    super(message);
    this.name = 'ModbusConfigError';
  }
}

const IPV4 =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;

/** Dotted-quad IPv4 without leading zeros, e.g. 192.168.1.10. */
export function isIpv4(value: string): boolean {
  return IPV4.test(value);
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Host and port of a legacy endpoint such as `tcp://192.168.1.10:502`. */
function parseLegacyEndpoint(endpoint: unknown): {
  host?: string;
  port?: number;
} {
  if (typeof endpoint !== 'string' || !endpoint.trim()) return {};
  const value = endpoint.trim();
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value)
    ? value
    : `tcp://${value}`;
  try {
    const url = new URL(withScheme);
    return {
      host: url.hostname || undefined,
      port: url.port ? Number(url.port) : undefined,
    };
  } catch {
    return {};
  }
}

function integer(
  value: unknown,
  field: ModbusConfigField,
  range: { default: number; min: number; max: number },
): number {
  if (value === undefined || value === null || value === '')
    return range.default;
  const number = typeof value === 'string' ? Number(value.trim()) : value;
  if (
    typeof number !== 'number' ||
    !Number.isInteger(number) ||
    number < range.min ||
    number > range.max
  ) {
    throw new ModbusConfigError(
      field,
      `${field} must be an integer from ${range.min} to ${range.max}`,
    );
  }
  return number;
}

function oneOf<T extends string | number>(
  value: unknown,
  field: ModbusConfigField,
  allowed: readonly T[],
  fallback: T,
): T {
  if (value === undefined || value === null || value === '') return fallback;
  const candidate =
    typeof fallback === 'number' && typeof value === 'string'
      ? Number(value.trim())
      : typeof value === 'string'
        ? value.trim()
        : value;
  if (!(allowed as readonly unknown[]).includes(candidate))
    throw new ModbusConfigError(
      field,
      `${field} must be one of ${allowed.join(', ')}`,
    );
  return candidate as T;
}

function tcpAddress(config: Record<string, unknown>) {
  const legacy = parseLegacyEndpoint(config.endpoint ?? config.url);
  const hostValue = config.host ?? legacy.host;
  const host = typeof hostValue === 'string' ? hostValue.trim() : '';
  if (!host) throw new ModbusConfigError('host', 'host is required');
  if (!isIpv4(host))
    throw new ModbusConfigError(
      'host',
      'host must be an IPv4 address such as 192.168.1.10',
    );
  return {
    host,
    port: integer(config.port ?? legacy.port, 'port', MODBUS_PORT),
  };
}

function timing(config: Record<string, unknown>) {
  return {
    timeoutMs: integer(config.timeoutMs, 'timeoutMs', MODBUS_TIMEOUT_MS),
    pollIntervalMs: integer(
      config.pollIntervalMs,
      'pollIntervalMs',
      MODBUS_POLL_INTERVAL_MS,
    ),
  };
}

function serialPath(value: unknown): string {
  const path = typeof value === 'string' ? value.trim() : '';
  if (!path) throw new ModbusConfigError('path', 'path is required');
  if (!MODBUS_SERIAL_PATH_PATTERN.test(path) || path.includes('..'))
    throw new ModbusConfigError(
      'path',
      'path must be a serial port such as /dev/ttyUSB0 or COM3',
    );
  return path;
}

/** Settings of a MODBUS_RTU connection (serial port or RTU over TCP). */
function normalizeRtuConfig(
  config: Record<string, unknown>,
): ModbusConnectionConfig {
  const transport = oneOf<ModbusRtuTransport>(
    typeof config.transport === 'string'
      ? config.transport.trim().toUpperCase()
      : config.transport,
    'transport',
    MODBUS_RTU_TRANSPORTS,
    'RTU',
  );
  const unitId = integer(config.unitId, 'unitId', MODBUS_RTU_UNIT_ID);
  if (transport === 'RTU_OVER_TCP')
    return {
      configVersion: MODBUS_CONFIG_VERSION,
      transport,
      ...tcpAddress(config),
      unitId,
      ...timing(config),
    };
  return {
    configVersion: MODBUS_CONFIG_VERSION,
    transport,
    path: serialPath(config.path),
    baudRate: oneOf(
      config.baudRate,
      'baudRate',
      MODBUS_BAUD_RATES,
      MODBUS_BAUD_RATE_DEFAULT,
    ),
    dataBits: oneOf(
      config.dataBits,
      'dataBits',
      MODBUS_DATA_BITS,
      transport === 'ASCII' ? 7 : 8,
    ),
    parity: oneOf(
      typeof config.parity === 'string'
        ? config.parity.toLowerCase()
        : config.parity,
      'parity',
      MODBUS_PARITIES,
      'none',
    ),
    stopBits: oneOf(config.stopBits, 'stopBits', MODBUS_STOP_BITS, 1),
    unitId,
    ...timing(config),
  };
}

function isRtuTransport(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    (MODBUS_RTU_TRANSPORTS as readonly string[]).includes(
      value.trim().toUpperCase(),
    )
  );
}

/**
 * Validates and normalizes a Modbus connection config; throws
 * ModbusConfigError otherwise. MODBUS_TCP accepts the current shape and the
 * legacy `endpoint` form. Without `type`, a stored `transport` marks a
 * MODBUS_RTU config.
 */
export function normalizeModbusConfig(
  raw: unknown,
  type?: string,
): ModbusConnectionConfig {
  const config = record(raw);
  const rtu =
    type === undefined
      ? isRtuTransport(config.transport)
      : type.trim().toUpperCase() === MODBUS_RTU_TYPE;
  if (rtu) return normalizeRtuConfig(config);
  return {
    configVersion: MODBUS_CONFIG_VERSION,
    ...tcpAddress(config),
    unitId: integer(config.unitId, 'unitId', MODBUS_UNIT_ID),
    ...timing(config),
  };
}

/** The normalized config, or null when it is not valid. */
export function tryNormalizeModbusConfig(
  raw: unknown,
  type?: string,
): ModbusConnectionConfig | null {
  try {
    return normalizeModbusConfig(raw, type);
  } catch {
    return null;
  }
}

/**
 * Identity of the device, for duplicate checks: address and unit. Devices on
 * one serial line or gateway differ by unit.
 */
export function modbusEndpointKey(raw: unknown, type?: string): string | null {
  const config = tryNormalizeModbusConfig(raw, type);
  if (!config) return null;
  if (isSerialConfig(config))
    return `modbus-serial://${config.path}/${config.unitId}`;
  const scheme =
    config.transport === 'RTU_OVER_TCP' ? 'modbus-rtu-tcp' : 'modbus-tcp';
  return `${scheme}://${config.host}:${config.port}/${config.unitId}`;
}

/** Short address for messages and test results: host:port/unit or path/unit. */
export function modbusAddressLabel(config: ModbusConnectionConfig): string {
  return isSerialConfig(config)
    ? `${config.path}/${config.unitId}`
    : `${config.host}:${config.port}/${config.unitId}`;
}

/**
 * Whether `path` is allowed by a comma-separated policy of serial port paths,
 * prefixes ending in "*" (/dev/ttyUSB*) and "*".
 */
export function isSerialPortAllowed(path: string, policy: string): boolean {
  return policy
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .some((entry) =>
      entry.endsWith('*')
        ? path.startsWith(entry.slice(0, -1))
        : entry === path,
    );
}

/**
 * Whether `host` (IPv4) is allowed by a comma-separated policy of exact
 * hosts, IPv4 CIDR ranges (192.168.1.0/24) and "*".
 */
export function isModbusHostAllowed(host: string, policy: string): boolean {
  const entries = policy
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  if (entries.includes('*')) return true;
  const address = ipv4ToNumber(host);
  return entries.some((entry) => {
    if (entry === host) return true;
    if (entry === 'localhost') return host === '127.0.0.1';
    const [network, bitsText] = entry.split('/');
    if (bitsText === undefined || address === null) return false;
    const base = ipv4ToNumber(network);
    const bits = Number(bitsText);
    if (base === null || !Number.isInteger(bits) || bits < 0 || bits > 32)
      return false;
    const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
    return (address & mask) >>> 0 === (base & mask) >>> 0;
  });
}

function ipv4ToNumber(value: string): number | null {
  if (!isIpv4(value)) return null;
  return (
    value.split('.').reduce((total, part) => (total << 8) + Number(part), 0) >>>
    0
  );
}
