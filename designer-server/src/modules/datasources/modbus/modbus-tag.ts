import {
  ModbusAddressError,
  assertModbusPoint,
  formatModbusAddress,
  isModbusDataType,
  normalizeModbusDecoding,
  parseModbusAddress,
} from './modbus-address';
import { MODBUS_DATA_TYPES } from './modbus.constants';

/** Fields of a tag write that matter for Modbus. */
export interface ModbusTagInput {
  address: string;
  dataType: string;
  access?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface NormalizedModbusTag {
  /** Canonical "<AREA>:<offset>". */
  address: string;
  dataType: string;
  access: 'READ';
  /** Derived identity on the connection: one tag per address and type. */
  externalId: string;
  /** Tag.config with `modbus` normalized; other keys are kept. */
  config: Record<string, unknown>;
}

/**
 * Validates a Modbus tag before it is stored (create, update, bulk, import).
 * Throws ModbusAddressError with the invalid field.
 */
export function normalizeModbusTag(input: ModbusTagInput): NormalizedModbusTag {
  const address = parseModbusAddress(input.address);
  const dataType = input.dataType.trim().toUpperCase();
  if (!isModbusDataType(dataType))
    throw new ModbusAddressError(
      'dataType',
      `dataType must be one of ${MODBUS_DATA_TYPES.join(', ')}`,
    );
  assertModbusPoint(address, dataType);
  const access = (input.access ?? 'READ').trim().toUpperCase();
  if (access !== 'READ')
    throw new ModbusAddressError(
      'access',
      'Modbus TCP tags are read-only (access READ)',
    );
  const metadata =
    input.metadata && typeof input.metadata === 'object' ? input.metadata : {};
  const modbus = normalizeModbusDecoding(metadata.modbus, dataType);
  const canonical = formatModbusAddress(address);
  return {
    address: canonical,
    dataType,
    access: 'READ',
    externalId: `${canonical}:${dataType}`,
    config: { ...metadata, modbus },
  };
}
