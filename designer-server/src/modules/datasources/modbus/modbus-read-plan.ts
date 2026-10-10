import {
  MODBUS_PROTOCOL_MAX_BITS,
  MODBUS_PROTOCOL_MAX_REGISTERS,
  type ModbusArea,
} from './modbus.constants';
import { isBitArea, modbusWidth, type ModbusPoint } from './modbus-address';

export interface PlannedPoint {
  key: string;
  point: ModbusPoint;
}

/** One Modbus request: `quantity` registers or bits of `area` from `offset`. */
export interface ModbusReadBlock {
  area: ModbusArea;
  offset: number;
  quantity: number;
  points: PlannedPoint[];
}

export interface ReadPlanOptions {
  /** Keys read on their own (e.g. after their merged block was refused). */
  isolated?: ReadonlySet<string>;
  maxRegisters?: number;
  maxBits?: number;
}

/**
 * Groups points into as few requests as possible without reading any address
 * no tag declares: points are merged only while their ranges touch or
 * overlap, and a block never exceeds the protocol limit of its area.
 */
export function planModbusReads(
  points: readonly PlannedPoint[],
  {
    isolated,
    maxRegisters = MODBUS_PROTOCOL_MAX_REGISTERS,
    maxBits = MODBUS_PROTOCOL_MAX_BITS,
  }: ReadPlanOptions = {},
): ModbusReadBlock[] {
  const blocks: ModbusReadBlock[] = [];
  const byArea = new Map<ModbusArea, PlannedPoint[]>();
  for (const item of points) {
    if (isolated?.has(item.key)) {
      blocks.push({
        area: item.point.area,
        offset: item.point.offset,
        quantity: modbusWidth(item.point.dataType),
        points: [item],
      });
      continue;
    }
    const list = byArea.get(item.point.area) ?? [];
    list.push(item);
    byArea.set(item.point.area, list);
  }
  for (const [area, list] of byArea) {
    const limit = isBitArea(area) ? maxBits : maxRegisters;
    list.sort(
      (a, b) =>
        a.point.offset - b.point.offset ||
        modbusWidth(a.point.dataType) - modbusWidth(b.point.dataType),
    );
    let current: ModbusReadBlock | null = null;
    for (const item of list) {
      const start = item.point.offset;
      const end = start + modbusWidth(item.point.dataType); // exclusive
      if (current) {
        const currentEnd = current.offset + current.quantity;
        const mergedEnd = Math.max(currentEnd, end);
        if (start <= currentEnd && mergedEnd - current.offset <= limit) {
          current.quantity = mergedEnd - current.offset;
          current.points.push(item);
          continue;
        }
      }
      current = { area, offset: start, quantity: end - start, points: [item] };
      blocks.push(current);
    }
  }
  return blocks;
}
