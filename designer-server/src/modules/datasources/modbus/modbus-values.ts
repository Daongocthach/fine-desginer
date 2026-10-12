import { MODBUS_QUALITY } from './modbus.constants';
import { modbusWidth, type ModbusPoint } from './modbus-address';
import { decodeRegisters, scaleValue } from './modbus-decoder';
import type { ModbusRawRead } from './modbus-client.service';

export interface DecodedPoint {
  /** Decoded value before scale/offset (BOOL: the bit). */
  rawValue: number | boolean | string | null;
  /** Engineering value (raw * scale + valueOffset), null when not decodable. */
  value: number | boolean | string | null;
  quality: string;
}

/**
 * Decodes one point from a block read that started at `blockOffset`. The
 * block must contain every register (or bit) of the point.
 */
export function decodePoint(
  point: ModbusPoint,
  read: Pick<ModbusRawRead, 'registers' | 'bits'>,
  blockOffset: number,
): DecodedPoint {
  const index = point.offset - blockOffset;
  if (point.dataType === 'BOOL') {
    const bit = read.bits?.[index];
    return typeof bit === 'boolean'
      ? { rawValue: bit, value: bit, quality: MODBUS_QUALITY.good }
      : { rawValue: null, value: null, quality: MODBUS_QUALITY.invalidValue };
  }
  const words = read.registers?.slice(
    index,
    index + modbusWidth(point.dataType),
  );
  if (!words || words.length < modbusWidth(point.dataType))
    return {
      rawValue: null,
      value: null,
      quality: MODBUS_QUALITY.invalidValue,
    };
  const raw = decodeRegisters(words, point.dataType, point.byteOrder);
  if (typeof raw === 'number' && !Number.isFinite(raw))
    // NaN/Infinity from a FLOAT32 that is not a float (wrong type or order).
    return {
      rawValue: null,
      value: null,
      quality: MODBUS_QUALITY.invalidValue,
    };
  return {
    rawValue: raw,
    value: scaleValue(raw, point.scale, point.valueOffset),
    quality: MODBUS_QUALITY.good,
  };
}
