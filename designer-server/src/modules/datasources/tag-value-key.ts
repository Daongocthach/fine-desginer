import { modbusPointOf, modbusValueKey } from './modbus/modbus-address';
import { MODBUS_TCP_TYPE } from './modbus/modbus.constants';

/** Protocols whose tags are read from a PLC by the collector. */
export const LIVE_DATASOURCE_TYPES: ReadonlySet<string> = new Set([
  'OPC_UA',
  MODBUS_TCP_TYPE,
]);

export function isLiveDatasourceType(type: string): boolean {
  return LIVE_DATASOURCE_TYPES.has(type.trim().toUpperCase());
}

/**
 * Key of a tag's live value in the TagValueStore. OPC UA tags use their
 * NodeId. Modbus tags use a key describing address, type and decoding; a tag
 * that is not a valid Modbus point gets a key the collector reports as a
 * configuration error, so the tag shows a bad quality instead of nothing.
 */
export function tagValueKey(tag: {
  id: string;
  address: string;
  dataType: string;
  config: unknown;
  datasource: { type: string };
}): string {
  if (tag.datasource.type.trim().toUpperCase() !== MODBUS_TCP_TYPE)
    return tag.address;
  try {
    return modbusValueKey(modbusPointOf(tag));
  } catch {
    return `mb|invalid|${tag.id}`;
  }
}
