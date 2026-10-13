import type { ModbusByteOrder, ModbusDataType } from './modbus.constants';
import { isBitArea, modbusWidth, type ModbusPoint } from './modbus-address';

/**
 * Pure encoding of values written to a Modbus tag: the inverse of
 * modbus-decoder. `words[0]` is the register at the lowest address.
 */

/** A value that cannot be written to the tag (wrong type or out of range). */
export class ModbusValueError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ModbusValueError';
  }
}

/** What one write sends: a single coil, or a block of registers. */
export type ModbusWritePayload =
  | { area: 'CO'; offset: number; bit: boolean }
  | { area: 'HR'; offset: number; registers: number[] };

const INTEGER_RANGES: Record<
  'INT16' | 'UINT16' | 'INT32' | 'UINT32',
  [number, number]
> = {
  INT16: [-32_768, 32_767],
  UINT16: [0, 65_535],
  INT32: [-2_147_483_648, 2_147_483_647],
  UINT32: [0, 4_294_967_295],
};

/** Reorders big-endian bytes (A first) into transmission order. */
function fromBigEndian(bytes: number[], order: ModbusByteOrder): number[] {
  if (bytes.length === 2)
    return order === 'BADC' || order === 'DCBA' ? [bytes[1], bytes[0]] : bytes;
  const [a, b, c, d] = bytes;
  switch (order) {
    case 'ABCD':
      return [a, b, c, d];
    case 'CDAB':
      return [c, d, a, b];
    case 'BADC':
      return [b, a, d, c];
    case 'DCBA':
      return [d, c, b, a];
  }
}

function wordsOf(bytes: number[]): number[] {
  const words: number[] = [];
  for (let index = 0; index < bytes.length; index += 2)
    words.push(((bytes[index] << 8) | bytes[index + 1]) & 0xffff);
  return words;
}

/** Accepts a number, or a numeric string such as "12.5". */
function toNumber(value: unknown): number {
  const number =
    typeof value === 'string' && value.trim() !== ''
      ? Number(value.trim())
      : value;
  if (typeof number !== 'number' || !Number.isFinite(number))
    throw new ModbusValueError('value must be a finite number');
  return number;
}

/** Accepts true/false, 1/0 and "true"/"false"/"1"/"0"/"on"/"off". */
export function toModbusBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === 0) return value === 1;
  if (typeof value === 'string') {
    const text = value.trim().toLowerCase();
    if (['true', '1', 'on'].includes(text)) return true;
    if (['false', '0', 'off'].includes(text)) return false;
  }
  throw new ModbusValueError('value must be true or false (1 or 0)');
}

/**
 * Raw register value of an engineering value: (value - offset) / scale.
 * The inverse of scaleValue; rounded to 12 significant digits.
 */
export function unscaleValue(value: number, scale = 1, offset = 0): number {
  if (scale === 1 && offset === 0) return value;
  const raw = (value - offset) / scale;
  return Number.isFinite(raw) ? Number(raw.toPrecision(12)) : raw;
}

/** Register words of a raw value (already unscaled). */
export function encodeRegisters(
  raw: number | string,
  dataType: Exclude<ModbusDataType, 'BOOL'>,
  order: ModbusByteOrder = 'ABCD',
): number[] {
  const width = modbusWidth(dataType);
  if (dataType === 'STRING') {
    if (typeof raw !== 'string')
      throw new ModbusValueError('value must be a string');
    const size = width * 2;
    if (raw.length > size)
      throw new ModbusValueError(`value must be at most ${size} characters`);
    const bytes = Array.from({ length: size }, (_, index) =>
      index < raw.length ? raw.charCodeAt(index) : 0,
    );
    if (bytes.some((byte) => byte > 0x7f))
      throw new ModbusValueError('value must be ASCII text');
    return wordsOf(fromBigEndian(bytes, order));
  }
  const number = toNumber(raw);
  const view = new DataView(new ArrayBuffer(width * 2));
  if (dataType === 'FLOAT32') {
    if (Math.abs(number) > 3.4028234663852886e38)
      throw new ModbusValueError('value is out of the FLOAT32 range');
    view.setFloat32(0, number);
  } else {
    // Tolerates float noise only (12.000000001); 1.5 is not an integer.
    const integer = Math.round(number);
    if (Math.abs(integer - number) > 1e-6)
      throw new ModbusValueError(`value must be an integer for ${dataType}`);
    const [min, max] = INTEGER_RANGES[dataType];
    if (integer < min || integer > max)
      throw new ModbusValueError(
        `value must be from ${min} to ${max} for ${dataType}`,
      );
    if (dataType === 'INT16') view.setInt16(0, integer);
    else if (dataType === 'UINT16') view.setUint16(0, integer);
    else if (dataType === 'INT32') view.setInt32(0, integer);
    else view.setUint32(0, integer);
  }
  const bytes = Array.from(new Uint8Array(view.buffer));
  return wordsOf(fromBigEndian(bytes, order));
}

/**
 * What to send to write `value` to a tag. Only coils (CO) and holding
 * registers (HR) are writable; discrete inputs and input registers are
 * read-only by the protocol.
 */
export function encodeModbusWrite(
  point: ModbusPoint,
  value: unknown,
): ModbusWritePayload {
  if (point.area === 'DI' || point.area === 'IR')
    throw new ModbusValueError(
      'Discrete inputs and input registers are read-only',
    );
  if (isBitArea(point.area))
    return { area: 'CO', offset: point.offset, bit: toModbusBool(value) };
  if (point.dataType === 'BOOL')
    throw new ModbusValueError('Registers must use a numeric data type');
  let raw: number | string;
  if (point.dataType === 'STRING') raw = String(value);
  else {
    const scaled = point.scale !== 1 || point.valueOffset !== 0;
    raw = unscaleValue(toNumber(value), point.scale, point.valueOffset);
    // A scaled integer tag stores steps of `scale`: round to the nearest step.
    if (scaled && point.dataType !== 'FLOAT32') raw = Math.round(raw);
  }
  return {
    area: 'HR',
    offset: point.offset,
    registers: encodeRegisters(raw, point.dataType, point.byteOrder),
  };
}
