export type MachineStatus = 'RUNNING' | 'STOPPED' | 'ALARM' | 'UNKNOWN';
export type MachineMode = 'AUTO' | 'MANUAL' | 'UNKNOWN';
export type SetStatus = 'ACTIVE' | 'NOT_COMMISSIONED';
export type ConnectionStatus = 'CONNECTED' | 'DISCONNECTED';
export type TemperatureStatus = 'NORMAL' | 'WARNING' | 'ALARM' | 'NO_DATA';

export interface Furnace {
  id: string;
  liquidSetting: number;
  liquidActual: number;
  heaterSetting: number;
  heaterActual: number;
  isSupplying: boolean;
  liquidLevelRawMm?: number | null;
  liquidLevelPercent?: number | null;
}

export interface TemperaturePoint {
  id: string;
  label: string;
  value: number | null;
  status: TemperatureStatus;
}

export interface CastingMachine {
  id: string;
  name: string;
  status: MachineStatus;
  mode?: MachineMode;
  productCode: string;
  moldId: string;
  moldImageLabel: string;
  cycleCount: number;
  cavityCount: number;
  productionQuantity: number;
  temperatures: TemperaturePoint[];
  temperatureSource?: 'LIVE' | 'NO_DATA' | 'MOCK';
}

export interface GbfInfo {
  code: string;
  status: 'RUNNING' | 'STOPPED' | 'UNKNOWN';
  isComplete: boolean;
  step?: number;
}

export interface PouringTimer {
  durationSeconds: number;
  remainingSeconds: number | null;
  status: 'ACTIVE' | 'OVERDUE' | 'IDLE';
}

export interface CastingSet {
  id: string;
  name: string;
  status: SetStatus;
  connection: ConnectionStatus;
  plcType?: string;
  liquidLevel?: number | null;
  liquidLevelRawMm?: number | null;
  furnaces: Furnace[];
  castingMachines: CastingMachine[];
  gbf?: GbfInfo;
  pouring?: PouringTimer;
  lastUpdate?: string;
}

export type ScadaProjectStatus = 'RUNNING' | 'DEVELOPMENT' | 'STOPPED';

export interface Plant {
  id: string;
  name: string;
  location?: string;
}

export interface Workshop {
  id: string;
  plantId: string;
  name: string;
  description?: string;
}

export interface ScadaProject {
  id: string;
  workshopId: string;
  name: string;
  description: string;
  status: ScadaProjectStatus;
  route: string;
  activeSets: number;
  totalSets: number;
  activeAlarms: number;
}
