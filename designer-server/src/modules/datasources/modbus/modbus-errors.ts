import { MODBUS_QUALITY } from './modbus.constants';

/**
 * Stable outcome codes of Modbus operations. These (not library or socket
 * messages) are the API contract; the frontend translates them.
 */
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
  | 'NETWORK_ERROR';

/** Names of the standard Modbus exception codes. */
export const MODBUS_EXCEPTION_NAMES: Record<number, string> = {
  1: 'ILLEGAL_FUNCTION',
  2: 'ILLEGAL_DATA_ADDRESS',
  3: 'ILLEGAL_DATA_VALUE',
  4: 'SERVER_DEVICE_FAILURE',
  5: 'ACKNOWLEDGE',
  6: 'SERVER_DEVICE_BUSY',
  8: 'MEMORY_PARITY_ERROR',
  10: 'GATEWAY_PATH_UNAVAILABLE',
  11: 'GATEWAY_TARGET_FAILED',
};

export class ModbusError extends Error {
  constructor(
    readonly code: ModbusErrorCode,
    /** Modbus exception code (1..255) for MODBUS_EXCEPTION. */
    readonly exceptionCode?: number,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'ModbusError';
  }

  /** The PLC answered: the connection itself is healthy. */
  get isDeviceResponse(): boolean {
    return this.code === 'MODBUS_EXCEPTION';
  }

  /** The socket can no longer be trusted and must be reopened. */
  get breaksConnection(): boolean {
    return (
      this.code === 'TIMEOUT' ||
      this.code === 'CONNECTION_CLOSED' ||
      this.code === 'INVALID_RESPONSE' ||
      this.code === 'NETWORK_ERROR' ||
      this.code === 'CONNECTION_REFUSED' ||
      this.code === 'HOST_UNREACHABLE'
    );
  }

  get exceptionName(): string | undefined {
    return this.exceptionCode === undefined
      ? undefined
      : (MODBUS_EXCEPTION_NAMES[this.exceptionCode] ?? 'UNKNOWN_EXCEPTION');
  }
}

function field(error: unknown, name: string): unknown {
  return error && typeof error === 'object'
    ? (error as Record<string, unknown>)[name]
    : undefined;
}

/**
 * Maps errors of modbus-serial and net.Socket to a ModbusError. Library
 * messages are never passed on.
 */
export function toModbusError(error: unknown): ModbusError {
  if (error instanceof ModbusError) return error;
  const modbusCode = field(error, 'modbusCode');
  if (typeof modbusCode === 'number')
    return new ModbusError('MODBUS_EXCEPTION', modbusCode);
  const code = String(field(error, 'code') ?? field(error, 'errno') ?? '');
  const message = String(field(error, 'message') ?? '');
  switch (code) {
    case 'ETIMEDOUT':
      return new ModbusError('TIMEOUT');
    case 'ECONNREFUSED':
      // modbus-serial reports "Port Not Open" with this errno as well.
      return message === 'Port Not Open'
        ? new ModbusError('CONNECTION_CLOSED')
        : new ModbusError('CONNECTION_REFUSED');
    case 'EHOSTUNREACH':
    case 'ENETUNREACH':
    case 'EHOSTDOWN':
    case 'EADDRNOTAVAIL':
      return new ModbusError('HOST_UNREACHABLE');
    case 'ECONNRESET':
    case 'EPIPE':
    case 'ECONNABORTED':
      return new ModbusError('CONNECTION_CLOSED');
  }
  if (/timed out/i.test(message)) return new ModbusError('TIMEOUT');
  // serialport reports open failures by message only.
  if (/no such file|cannot open|ENOENT/i.test(message))
    return new ModbusError('PORT_NOT_FOUND');
  if (/cannot lock|resource busy|EBUSY|access denied|EACCES/i.test(message))
    return new ModbusError('PORT_BUSY');
  if (/CRC|length|unexpected|data length/i.test(message))
    return new ModbusError('INVALID_RESPONSE');
  return new ModbusError('NETWORK_ERROR');
}

/** Quality of a tag whose read failed with `error` and has no last value. */
export function qualityForError(error: ModbusError): string {
  if (error.code === 'MODBUS_EXCEPTION') {
    if (error.exceptionCode === 2) return MODBUS_QUALITY.badAddress;
    if (error.exceptionCode === 1) return MODBUS_QUALITY.badFunction;
    return MODBUS_QUALITY.deviceFailure;
  }
  if (error.code === 'TIMEOUT') return MODBUS_QUALITY.timeout;
  if (
    error.code === 'CONFIG_ERROR' ||
    error.code === 'HOST_NOT_ALLOWED' ||
    error.code === 'PORT_NOT_ALLOWED'
  )
    return MODBUS_QUALITY.configError;
  return MODBUS_QUALITY.noCommunication;
}

const ERROR_MESSAGES: Record<ModbusErrorCode, string> = {
  TIMEOUT: 'Modbus: the device did not answer in time',
  CONNECTION_REFUSED: 'Modbus: the device refused the connection',
  HOST_UNREACHABLE: 'Modbus: the device host is unreachable',
  CONNECTION_CLOSED: 'Modbus: the device closed the connection',
  INVALID_RESPONSE: 'Modbus: invalid response from the device',
  MODBUS_EXCEPTION: 'Modbus: the device answered with an exception',
  CONFIG_ERROR: 'Modbus: the connection settings are invalid',
  HOST_NOT_ALLOWED: 'Modbus: the backend may not connect to this host',
  PORT_NOT_ALLOWED: 'Modbus: the backend may not open this serial port',
  PORT_NOT_FOUND: 'Modbus: the serial port does not exist',
  PORT_BUSY: 'Modbus: the serial port is in use or not accessible',
  BUSY: 'Modbus: too many requests are waiting for the device',
  NETWORK_ERROR: 'Modbus: network error',
};

/** Stable English message of an error (datasource errors of live values). */
export function modbusErrorMessage(error: ModbusError): string {
  return ERROR_MESSAGES[error.code];
}
