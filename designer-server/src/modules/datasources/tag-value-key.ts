import { STATIC_DRIVERS } from './drivers/datasource-drivers';

/**
 * Datasources whose tags the collector keeps current in the store: read from a
 * device, or from the internal variable store.
 */
export function isLiveDatasourceType(type: string): boolean {
  return STATIC_DRIVERS.for(type)?.live ?? false;
}

/**
 * Key of a tag's live value in the TagValueStore, chosen by the protocol
 * driver: OPC UA tags use their NodeId (the address); Modbus and MQTT tags a
 * key describing address, type and decoding (a tag that is not a valid point
 * gets a key the collector reports as a configuration error); internal
 * variables their tag ID (their name may change).
 */
export function tagValueKey(tag: {
  id: string;
  address: string;
  dataType: string;
  config: unknown;
  datasource: { type: string };
}): string {
  return (
    STATIC_DRIVERS.for(tag.datasource.type)?.valueKey?.(tag) ?? tag.address
  );
}
