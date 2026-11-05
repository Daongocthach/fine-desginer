import type { CastingMachine, CastingSet, TemperaturePoint } from '../../../../scada_platform/frontend/src/types/scada';

function makeTemperatures(seed: number): TemperaturePoint[] {
  return Array.from({ length: 24 }, (_, index) => {
    const raw = 176 + ((index * 7 + seed * 11) % 22) + ((index + seed) % 10) / 10;
    const status = raw >= 195 ? 'ALARM' : raw >= 191 ? 'WARNING' : 'NORMAL';
    return {
      id: `t${String(index + 1).padStart(2, '0')}`,
      label: `T${String(index + 1).padStart(2, '0')}`,
      value: Number(raw.toFixed(1)),
      status,
    };
  });
}

function machine(
  id: string,
  name: string,
  seed: number,
  status: CastingMachine['status'],
  productCode: string,
  moldId: string,
  cycleCount: number,
  cavityCount: CastingMachine['cavityCount'],
): CastingMachine {
  return {
    id,
    name,
    status,
    productCode,
    moldId,
    moldImageLabel: moldId,
    cycleCount,
    cavityCount,
    productionQuantity: cycleCount * cavityCount,
    temperatures: makeTemperatures(seed),
  };
}

export const castingSets: CastingSet[] = [
  {
    id: 'set-1',
    name: 'SET 1',
    status: 'ACTIVE',
    connection: 'CONNECTED',
    plcType: 'KEYENCE - MODBUS TCP',
    lastUpdate: '15:14:20',
    furnaces: [
      { id: 'AA', liquidSetting: 710, liquidActual: 708.4, heaterSetting: 720, heaterActual: 718.2, isSupplying: true },
      { id: 'AB', liquidSetting: 705, liquidActual: 704.1, heaterSetting: 715, heaterActual: 713.8, isSupplying: false },
      { id: 'AC', liquidSetting: 700, liquidActual: 697.8, heaterSetting: 710, heaterActual: 708.7, isSupplying: false },
    ],
    castingMachines: [
      machine('s1-m1', 'C-MC1-AL', 1, 'RUNNING', 'A2002041', '---', 3145, 4),
      machine('s1-m2', 'C-MC2-AL', 2, 'STOPPED', 'A2002041', '---', 2105, 2),
    ],
    gbf: { code: 'GBF-A03', status: 'RUNNING', isComplete: true },
    pouring: { durationSeconds: 14400, remainingSeconds: 11922, status: 'ACTIVE' },
  },
  {
    id: 'set-2',
    name: 'SET 2',
    status: 'ACTIVE',
    connection: 'CONNECTED',
    plcType: 'KEYENCE - MODBUS TCP',
    lastUpdate: '15:14:19',
    furnaces: [
      { id: 'BA', liquidSetting: 712, liquidActual: 711.1, heaterSetting: 722, heaterActual: 720.2, isSupplying: false },
      { id: 'BB', liquidSetting: 708, liquidActual: 706.7, heaterSetting: 718, heaterActual: 716.4, isSupplying: true },
      { id: 'BC', liquidSetting: 702, liquidActual: 700.3, heaterSetting: 712, heaterActual: 709.9, isSupplying: false },
    ],
    castingMachines: [
      machine('s2-m1', 'C-MC3-AL', 3, 'RUNNING', 'A2002041', '---', 2140, 4),
      machine('s2-m2', 'C-MC4-AL', 4, 'RUNNING', 'A2002041', '---', 3970, 2),
    ],
    gbf: { code: 'GBF-B07', status: 'RUNNING', isComplete: false },
    pouring: { durationSeconds: 14400, remainingSeconds: -876, status: 'OVERDUE' },
  },
  {
    id: 'set-3',
    name: 'SET 3',
    status: 'ACTIVE',
    connection: 'CONNECTED',
    plcType: 'SIEMENS S7-1500 - OPC UA',
    lastUpdate: '15:14:20',
    furnaces: [
      { id: 'C', liquidSetting: 715, liquidActual: 713.9, heaterSetting: 725, heaterActual: 723.2, isSupplying: true },
      { id: 'D', liquidSetting: 710, liquidActual: 709.2, heaterSetting: 720, heaterActual: 718.5, isSupplying: false },
    ],
    castingMachines: [
      machine('s3-m1', 'C-MC5-AL', 5, 'ALARM', 'A2512110', '---', 1625, 2),
      machine('s3-m2', 'C-MC6-AL', 6, 'RUNNING', 'A2512110', '---', 1545, 4),
    ],
    gbf: { code: 'GBF-C02', status: 'RUNNING', isComplete: true },
    pouring: { durationSeconds: 14400, remainingSeconds: 6135, status: 'ACTIVE' },
  },
  {
    id: 'set-4', name: 'SET 4', status: 'NOT_COMMISSIONED', connection: 'DISCONNECTED', furnaces: [], castingMachines: [],
  },
  {
    id: 'set-5', name: 'SET 5', status: 'NOT_COMMISSIONED', connection: 'DISCONNECTED', furnaces: [], castingMachines: [],
  },
];
