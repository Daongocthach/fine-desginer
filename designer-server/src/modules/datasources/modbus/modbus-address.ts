import {
  MODBUS_16BIT_BYTE_ORDERS,
  MODBUS_AREAS,
  MODBUS_BYTE_ORDERS,
  MODBUS_DATA_TYPES,
  MODBUS_MAX_ADDRESS,
  MODBUS_TAG_CONFIG_VERSION,
  MODBUS_WRITABLE_AREAS,
  type ModbusArea,
  type ModbusByteOrder,
  type ModbusDataType,
} from './modbus.constants';

/**
 * A Modbus tag is stored as:
 *
 * - Tag.address:  "<AREA>:<offset>", e.g. "HR:100". AREA is CO (coil),
 *   DI (discrete input), HR (holding register) or IR (input register); offset
 *   is the zero-based protocol address (0..65535), never a 4xxxx reference.
 * - Tag.dataType: BOOL, INT16, UINT16, INT32, UINT32 or FLOAT32.
 * - Tag.config.modbus: decoding only (byte order, scale, value offset).
 *
 * Address and data type live only in their columns; the config never repeats
 * them, so they cannot disagree.
 */
export interface ModbusAddress {
  area: ModbusArea;
  offset: number;
}

export interface ModbusDecoding {
  byteOrder: ModbusByteOrder;
  /** value = raw * scale + valueOffset */
  scale: number;
  valueOffset: number;
}

export interface ModbusTagConfig extends ModbusDecoding {
  configVersion: number;
}

/** Everything needed to read and decode one tag. */
export interface ModbusPoint extends ModbusAddress, ModbusDecoding {
  dataType: ModbusDataType;
}

export class ModbusAddressError extends Error {
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(message);
    this.name = 'ModbusAddressError';
  }
}

export function isModbusArea(value: unknown): value is ModbusArea {
  return (MODBUS_AREAS as readonly unknown[]).includes(value);
}

export function isModbusDataType(value: unknown): value is ModbusDataType {
  return (MODBUS_DATA_TYPES as readonly unknown[]).includes(value);
}

export function isBitArea(area: ModbusArea): boolean {
  return area === 'CO' || area === 'DI';
}

/** Coils and holding registers; DI and IR are read-only. */
export function isModbusWritableArea(area: ModbusArea): boolean {
  return MODBUS_WRITABLE_AREAS.includes(area);
}

/** Registers (or bits) a value of `dataType` occupies. */
export function modbusWidth(dataType: ModbusDataType): number {
  return dataType === 'INT32' || dataType === 'UINT32' || dataType === 'FLOAT32'
    ? 2
    : 1;
}

export function formatModbusAddress({ area, offset }: ModbusAddress): string {
  return `${area}:${offset}`;
}

/** Parses "HR:100" (case-insensitive, spaces allowed around parts). */
export function parseModbusAddress(value: string): ModbusAddress {
  const match = /^\s*([A-Za-z]{2})\s*:\s*(\d{1,5})\s*$/.exec(value);
  const area = match?.[1].toUpperCase();
  if (!match || !isModbusArea(area))
    throw new ModbusAddressError(
      'address',
      'Modbus address must look like HR:100 (area CO, DI, HR or IR, zero-based offset)',
    );
  const offset = Number(match[2]);
  if (offset > MODBUS_MAX_ADDRESS)
    throw new ModbusAddressError(
      'address',
      `Modbus offset must be from 0 to ${MODBUS_MAX_ADDRESS}`,
    );
  return { area, offset };
}

/** Checks that the type fits the area and the last register is addressable. */
export function assertModbusPoint(
  address: ModbusAddress,
  dataType: ModbusDataType,
): void {
  if (isBitArea(address.area) !== (dataType === 'BOOL'))
    throw new ModbusAddressError(
      'dataType',
      isBitArea(address.area)
        ? 'Coils and discrete inputs must use BOOL'
        : 'Registers must use INT16, UINT16, INT32, UINT32 or FLOAT32',
    );
  const last = address.offset + modbusWidth(dataType) - 1;
  if (last > MODBUS_MAX_ADDRESS)
    throw new ModbusAddressError(
      'address',
      `A ${dataType} at offset ${address.offset} ends at ${last}, past ${MODBUS_MAX_ADDRESS}`,
    );
}

function finite(value: unknown, field: string, fallback: number): number {
  if (value === undefined || value === null || value === '') return fallback;
  const number = typeof value === 'string' ? Number(value.trim()) : value;
  if (typeof number !== 'number' || !Number.isFinite(number))
    throw new ModbusAddressError(field, `${field} must be a finite number`);
  return number;
}

/**
 * Validates the decoding part of a tag config (`raw` is Tag.config.modbus or
 * undefined for the defaults).
 */
export function normalizeModbusDecoding(
  raw: unknown,
  dataType: ModbusDataType,
): ModbusTagConfig {
  const config =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const allowed =
    modbusWidth(dataType) === 2 ? MODBUS_BYTE_ORDERS : MODBUS_16BIT_BYTE_ORDERS;
  const byteOrder =
    config.byteOrder === undefined || dataType === 'BOOL'
      ? 'ABCD'
      : config.byteOrder;
  if (!(allowed as readonly unknown[]).includes(byteOrder))
    throw new ModbusAddressError(
      'byteOrder',
      `byteOrder must be one of ${allowed.join(', ')} for ${dataType}`,
    );
  const scale = dataType === 'BOOL' ? 1 : finite(config.scale, 'scale', 1);
  if (scale === 0) throw new ModbusAddressError('scale', 'scale must not be 0');
  const valueOffset =
    dataType === 'BOOL' ? 0 : finite(config.valueOffset, 'valueOffset', 0);
  return {
    configVersion: MODBUS_TAG_CONFIG_VERSION,
    byteOrder: byteOrder as ModbusByteOrder,
    scale,
    valueOffset,
  };
}

/** Reads a stored tag; throws ModbusAddressError when it is not a valid Modbus tag. */
export function modbusPointOf(tag: {
  address: string;
  dataType: string;
  config: unknown;
}): ModbusPoint {
  const address = parseModbusAddress(tag.address);
  const dataType = tag.dataType.trim().toUpperCase();
  if (!isModbusDataType(dataType))
    throw new ModbusAddressError(
      'dataType',
      `dataType must be one of ${MODBUS_DATA_TYPES.join(', ')}`,
    );
  assertModbusPoint(address, dataType);
  const config =
    tag.config && typeof tag.config === 'object' && !Array.isArray(tag.config)
      ? (tag.config as Record<string, unknown>).modbus
      : undefined;
  const decoding = normalizeModbusDecoding(config, dataType);
  return {
    ...address,
    dataType,
    byteOrder: decoding.byteOrder,
    scale: decoding.scale,
    valueOffset: decoding.valueOffset,
  };
}

/**
 * Key of a tag's value in the shared TagValueStore. It describes the whole
 * read (address, type, decoding), so tags that read the same thing share one
 * value and a changed decoding never reuses an old value.
 */
export function modbusValueKey(point: ModbusPoint): string {
  return [
    'mb',
    point.area,
    point.offset,
    point.dataType,
    point.byteOrder,
    point.scale,
    point.valueOffset,
  ].join('|');
}

export function isModbusValueKey(key: string): boolean {
  return key.startsWith('mb|');
}

/** Inverse of modbusValueKey; null for a key that is not a valid point. */
export function parseModbusValueKey(key: string): ModbusPoint | null {
  const parts = key.split('|');
  if (parts.length !== 7 || parts[0] !== 'mb') return null;
  const [, area, offset, dataType, byteOrder, scale, valueOffset] = parts;
  try {
    const point = modbusPointOf({
      address: `${area}:${offset}`,
      dataType,
      config: { modbus: { byteOrder, scale, valueOffset } },
    });
    return modbusValueKey(point) === key ? point : null;
  } catch {
    return null;
  }
}
