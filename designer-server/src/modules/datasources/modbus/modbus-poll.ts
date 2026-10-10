import type { StoredTagValue } from '../tag-value-store.service';
import { modbusWidth, parseModbusValueKey } from './modbus-address';
import type { ModbusClientService } from './modbus-client.service';
import type { ModbusConnectionConfig } from './modbus-config';
import { ModbusError, qualityForError } from './modbus-errors';
import {
  planModbusReads,
  type ModbusReadBlock,
  type PlannedPoint,
} from './modbus-read-plan';
import { decodePoint } from './modbus-values';
import { MODBUS_QUALITY } from './modbus.constants';

export interface ModbusPollState {
  /** Keys whose merged block was refused; they are read one by one. */
  isolated: Set<string>;
  /** Last good reading per key, kept while the PLC cannot be read. */
  lastGood: Map<string, StoredTagValue>;
}

export interface ModbusPollResult {
  values: Map<string, StoredTagValue>;
  /** Set when the PLC could not be reached; per-tag exceptions are not errors. */
  error?: ModbusError;
}

/**
 * Reads the values of `keys` (see modbusValueKey) in as few requests as
 * possible. A Modbus exception only marks the tags of its block (a refused
 * merged block is retried tag by tag), so one wrong address never hides the
 * valid ones. A connection failure stops the cycle: every remaining tag keeps
 * its last value with an uncertain quality and its real timestamp.
 */
export async function pollModbus(
  client: ModbusClientService,
  config: ModbusConnectionConfig | null,
  keys: readonly string[],
  state: ModbusPollState = { isolated: new Set(), lastGood: new Map() },
  now = Date.now,
): Promise<ModbusPollResult> {
  const values = new Map<string, StoredTagValue>();
  const points: PlannedPoint[] = [];
  for (const key of keys) {
    const point = parseModbusValueKey(key);
    if (point) points.push({ key, point });
    else
      values.set(
        key,
        failed(undefined, new ModbusError('CONFIG_ERROR'), now()),
      );
  }
  if (!config) {
    const error = new ModbusError('CONFIG_ERROR');
    for (const { key } of points)
      values.set(key, failed(state.lastGood.get(key), error, now()));
    return { values, error };
  }

  const read = async (block: ModbusReadBlock): Promise<void> => {
    const raw = await client.read(config, block);
    const timestamp = new Date(raw.readAt).toISOString();
    for (const { key, point } of block.points) {
      const decoded = decodePoint(point, raw, block.offset);
      const value: StoredTagValue = {
        value: decoded.value,
        quality: decoded.quality,
        timestamp,
        readAt: raw.readAt,
      };
      values.set(key, value);
      if (decoded.quality === MODBUS_QUALITY.good)
        state.lastGood.set(key, value);
    }
  };

  const blocks = planModbusReads(points, { isolated: state.isolated });
  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    try {
      await read(block);
    } catch (error) {
      const failure =
        error instanceof ModbusError ? error : new ModbusError('NETWORK_ERROR');
      if (failure.isDeviceResponse) {
        if (block.points.length > 1) {
          // Find the tags the PLC refuses; the others are read normally.
          for (const item of block.points) state.isolated.add(item.key);
          const singles = block.points.map((item) => ({
            area: item.point.area,
            offset: item.point.offset,
            quantity: modbusWidth(item.point.dataType),
            points: [item],
          }));
          blocks.splice(index + 1, 0, ...singles);
          continue;
        }
        for (const { key } of block.points)
          values.set(key, failed(undefined, failure, now()));
        continue;
      }
      for (const rest of blocks.slice(index))
        for (const { key } of rest.points)
          values.set(key, failed(state.lastGood.get(key), failure, now()));
      return { values, error: failure };
    }
  }
  return { values };
}

function failed(
  last: StoredTagValue | undefined,
  error: ModbusError,
  readAt: number,
): StoredTagValue {
  // A device exception means the tag itself is wrong: no last value is kept.
  if (last && !error.isDeviceResponse)
    return {
      value: last.value,
      quality: MODBUS_QUALITY.lastKnown,
      timestamp: last.timestamp,
      readAt,
    };
  return {
    value: null,
    quality: qualityForError(error),
    timestamp: new Date(readAt).toISOString(),
    readAt,
  };
}
