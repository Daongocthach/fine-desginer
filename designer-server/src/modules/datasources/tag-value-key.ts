import { modbusPointOf, modbusValueKey } from './modbus/modbus-address';
import { MODBUS_TCP_TYPE } from './modbus/modbus.constants';
import { mqttPointOf, mqttValueKey } from './mqtt/mqtt-tag';
import { MQTT_TYPE } from './mqtt/mqtt.constants';
import { INTERNAL_TYPE, variableValueKey } from './internal/internal-variable';

/**
 * Datasources whose tags the collector keeps current in the store: read from a
 * PLC, or from the internal variable store.
 */
export const LIVE_DATASOURCE_TYPES: ReadonlySet<string> = new Set([
  'OPC_UA',
  MODBUS_TCP_TYPE,
  MQTT_TYPE,
  INTERNAL_TYPE,
]);

export function isLiveDatasourceType(type: string): boolean {
  return LIVE_DATASOURCE_TYPES.has(type.trim().toUpperCase());
}

/**
 * Key of a tag's live value in the TagValueStore. OPC UA tags use their
 * NodeId. Modbus tags use a key describing address, type and decoding; a tag
 * that is not a valid Modbus point gets a key the collector reports as a
 * configuration error, so the tag shows a bad quality instead of nothing.
 * MQTT tags use a key with type, JSON path and topic (invalid ones likewise).
 * Internal variables use their tag ID (their name may change).
 */
export function tagValueKey(tag: {
  id: string;
  address: string;
  dataType: string;
  config: unknown;
  datasource: { type: string };
}): string {
  const type = tag.datasource.type.trim().toUpperCase();
  if (type === INTERNAL_TYPE) return variableValueKey(tag.id);
  if (type === MQTT_TYPE) {
    try {
      return mqttValueKey(mqttPointOf(tag));
    } catch {
      return `mq|invalid|${tag.id}`;
    }
  }
  if (type !== MODBUS_TCP_TYPE) return tag.address;
  try {
    return modbusValueKey(modbusPointOf(tag));
  } catch {
    return `mb|invalid|${tag.id}`;
  }
}
