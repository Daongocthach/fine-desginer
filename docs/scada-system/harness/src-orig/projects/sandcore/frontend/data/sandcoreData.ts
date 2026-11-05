import type { TemperaturePoint, TemperatureStatus } from '../../../../scada_platform/frontend/src/types/scada';
import type { SandcoreSet } from '../types/sandcore';
import moldA2002041 from '../../assets/images/A2002041.png';
import moldA2512110 from '../../assets/images/A2512110.png';

export const sandcoreProducts = ['A2512110', 'A2002041'];

const moldImages: Record<string, string> = {
  A2002041: moldA2002041,
  A2512110: moldA2512110,
};

export function moldImageForProduct(productCode: string, fallback = moldA2512110): string {
  return moldImages[productCode.trim().toUpperCase()] ?? fallback;
}

function temperatures(seed: number, noData: number[] = [], _alarm: number[] = [], startPoint = 1): TemperaturePoint[] {
  return Array.from({ length: 16 }, (_, index) => {
    const localPoint = index + 1;
    const point = startPoint + index;
    const value = noData.includes(localPoint) ? null : Number((176 + ((seed * 13 + localPoint * 7) % 29) + (localPoint % 3) * 0.4).toFixed(1));
    let status: TemperatureStatus = 'NORMAL';
    if (value === null) status = 'NO_DATA';
    return { id: `T${String(point).padStart(2, '0')}`, label: `T${String(point).padStart(2, '0')}`, value, status };
  });
}

export const initialSandcoreSets: SandcoreSet[] = [
  {
    id: 'sandcore-set-1', name: 'SET 1', connection: 'CONNECTED', plcType: 'KEYENCE · MODBUS TCP',
    productCode: 'A2512110', machineName: 'S-MC1-AL', machineStatus: 'RUNNING',
    moldCode: '---', moldImage: moldA2512110, lastUpdate: '15:14:20',
    zones: [{ id: 'FULL', label: 'MOLD TEMPERATURE', temperatures: temperatures(1) }],
  },
  {
    id: 'sandcore-set-2', name: 'SET 2', connection: 'CONNECTED', plcType: 'KEYENCE · MODBUS TCP',
    productCode: 'A2512110', machineName: 'S-MC2-AL', machineStatus: 'STOPPED',
    moldCode: '---', moldImage: moldA2512110, lastUpdate: '15:14:18',
    zones: [{ id: 'FULL', label: 'MOLD TEMPERATURE', temperatures: temperatures(2, [8, 16]) }],
  },
  {
    id: 'sandcore-set-3', name: 'SET 3', connection: 'DISCONNECTED', plcType: 'KEYENCE · MODBUS TCP',
    productCode: 'A2512110', machineName: 'S-MC3-AL', machineStatus: 'ALARM',
    moldCode: '---', moldImage: moldA2512110, lastUpdate: '15:13:42',
    zones: [
      { id: 'LEFT', label: 'LEFT MOLD', temperatures: temperatures(3, [1, 2, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15, 16], [], 17) },
      { id: 'RIGHT', label: 'RIGHT MOLD', temperatures: temperatures(4, [1, 2, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16], [4]) },
    ],
  },
  {
    id: 'sandcore-set-4', name: 'SET 4', connection: 'CONNECTED', plcType: 'KEYENCE · MODBUS TCP',
    productCode: 'A2512110', machineName: 'S-MC4-AL', machineStatus: 'RUNNING',
    moldCode: '---', moldImage: moldA2512110, lastUpdate: '15:14:19',
    zones: [
      { id: 'LEFT', label: 'LEFT MOLD', temperatures: temperatures(5, [6, 10, 11, 12, 15, 16], [], 17) },
      { id: 'RIGHT', label: 'RIGHT MOLD', temperatures: temperatures(6, [6, 7, 8, 9, 10, 11, 12, 15, 16]) },
    ],
  },
];
