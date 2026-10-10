import {
  MODBUS_CONFIG_VERSION,
  MODBUS_POLL_INTERVAL_MS,
  MODBUS_PORT,
  MODBUS_TIMEOUT_MS,
  MODBUS_UNIT_ID,
} from './modbus.constants';

/**
 * Connection settings of a MODBUS_TCP datasource, as stored in
 * Datasource.config. `host` + `port` are the only source of the address; the
 * legacy `endpoint` ("tcp://host:port") is read once and not stored again.
 */
export interface ModbusConnectionConfig {
  configVersion: number;
  host: string;
  port: number;
  unitId: number;
  timeoutMs: number;
  pollIntervalMs: number;
}

/** A field of the connection config that is missing or out of range. */
export class ModbusConfigError extends Error {
  constructor(
    readonly field: keyof ModbusConnectionConfig | 'config',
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
  field: keyof ModbusConnectionConfig,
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

/**
 * Validates and normalizes a Modbus TCP connection config. Accepts the current
 * shape and the legacy `endpoint` form; throws ModbusConfigError otherwise.
 */
export function normalizeModbusConfig(raw: unknown): ModbusConnectionConfig {
  const config = record(raw);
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
    configVersion: MODBUS_CONFIG_VERSION,
    host,
    port: integer(config.port ?? legacy.port, 'port', MODBUS_PORT),
    unitId: integer(config.unitId, 'unitId', MODBUS_UNIT_ID),
    timeoutMs: integer(config.timeoutMs, 'timeoutMs', MODBUS_TIMEOUT_MS),
    pollIntervalMs: integer(
      config.pollIntervalMs,
      'pollIntervalMs',
      MODBUS_POLL_INTERVAL_MS,
    ),
  };
}

/** The normalized config, or null when it is not valid. */
export function tryNormalizeModbusConfig(
  raw: unknown,
): ModbusConnectionConfig | null {
  try {
    return normalizeModbusConfig(raw);
  } catch {
    return null;
  }
}

/** Identity of the PLC endpoint, for duplicate checks: host, port and unit. */
export function modbusEndpointKey(raw: unknown): string | null {
  const config = tryNormalizeModbusConfig(raw);
  return config
    ? `modbus-tcp://${config.host}:${config.port}/${config.unitId}`
    : null;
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
