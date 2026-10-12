import type { ModbusByteOrder, ModbusDataType } from './modbus.constants';
import { modbusWidth } from './modbus-address';

/**
 * Pure decoding of Modbus register words. A register is a 16-bit word sent
 * high byte first; `words[0]` is the register at the lowest address.
 */

/** Bytes A..D of one or two registers in transmission order. */
function bytesOf(words: readonly number[], count: number): number[] {
  const bytes: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const word = words[index];
    if (!Number.isInteger(word) || word < 0 || word > 0xffff)
      throw new RangeError(`Register ${index} is not a 16-bit word`);
    bytes.push((word >> 8) & 0xff, word & 0xff);
  }
  return bytes;
}

/**
 * Reorders transmitted bytes into big-endian (A = most significant first).
 * ABCD: as sent. CDAB: words swapped (low word first). BADC: bytes swapped in
 * each word. DCBA: fully reversed (little endian).
 */
function toBigEndian(bytes: number[], order: ModbusByteOrder): number[] {
  if (bytes.length === 2)
    return order === 'BADC' || order === 'DCBA' ? [bytes[1], bytes[0]] : bytes;
  const [b0, b1, b2, b3] = bytes;
  switch (order) {
    case 'ABCD':
      return [b0, b1, b2, b3];
    case 'CDAB':
      return [b2, b3, b0, b1];
    case 'BADC':
      return [b1, b0, b3, b2];
    case 'DCBA':
      return [b3, b2, b1, b0];
  }
}

/**
 * Raw value of a register type before scaling. FLOAT32 is rounded to the 7
 * significant digits a 32-bit float carries (1.1, not 1.100000023841858).
 */
export function decodeRegisters(
  words: readonly number[],
  dataType: Exclude<ModbusDataType, 'BOOL'>,
  order: ModbusByteOrder = 'ABCD',
): number | string {
  const width = modbusWidth(dataType);
  if (words.length < width)
    throw new RangeError(`${dataType} needs ${width} registers`);
  const view = new DataView(
    Uint8Array.from(toBigEndian(bytesOf(words, width), order)).buffer,
  );
  switch (dataType) {
    case 'INT16':
      return view.getInt16(0);
    case 'UINT16':
      return view.getUint16(0);
    case 'INT32':
      return view.getInt32(0);
    case 'UINT32':
      return view.getUint32(0);
    case 'FLOAT32': {
      const value = view.getFloat32(0);
      return Number.isFinite(value) ? Number(value.toPrecision(7)) : value;
    }
    case 'STRING': {
      const bytes = toBigEndian(bytesOf(words, width), order);
      return String.fromCharCode(...bytes).replace(/\0+$/, '');
    }
  }
}

/**
 * Engineering value: raw * scale + offset. Results are rounded to 12
 * significant digits so 0.1 * 3 reads 0.3, not 0.30000000000000004.
 */
export function scaleValue(
  raw: number | string,
  scale = 1,
  offset = 0,
): number | string {
  if (typeof raw !== 'number') return raw;
  if (scale === 1 && offset === 0) return raw;
  const value = raw * scale + offset;
  return Number.isFinite(value) ? Number(value.toPrecision(12)) : value;
}
