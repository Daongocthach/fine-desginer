import type { ConnectionStatus, MachineStatus, TemperaturePoint } from '../../../../scada_platform/frontend/src/types/scada';

export interface SandcoreMoldZone {
  id: 'FULL' | 'LEFT' | 'RIGHT';
  label: string;
  temperatures: TemperaturePoint[];
}

export interface SandcoreSet {
  id: string;
  name: string;
  connection: ConnectionStatus | 'PARTIAL';
  plcType: string;
  productCode: string;
  machineName: string;
  machineStatus: MachineStatus;
  moldCode: string;
  moldImage: string;
  zones: SandcoreMoldZone[];
  lastUpdate: string;
}
