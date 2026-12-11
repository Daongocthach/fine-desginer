import {
  colorParam,
  DARK,
  MOTOR_BLUE,
  num,
  part,
  STEEL,
  str,
  type EquipmentKind,
  type EquipmentMotion,
} from './equipment-types';
import { box, cylinder, cylinderX, merge, sphere, torus, xf } from './mesh';

const valve: EquipmentKind = {
  kind: 'valve',
  category: 'valves',
  summary:
    'Flanged valve on a pipe along X. Parts: Body, Flanges, Bonnet, then by operator: Handwheel (spins about y), Lever (angle y: 0 open … 90 closed) or Actuator + Indicator (angle y 0–90)',
  params: [
    {
      key: 'pipeDiameter',
      type: 'number',
      def: 0.15,
      min: 0.015,
      max: 2,
      help: 'Pipe outer diameter m',
    },
    {
      key: 'valveType',
      type: 'enum',
      def: 'gate',
      values: ['gate', 'globe', 'ball', 'butterfly'],
      help: 'Body type',
    },
    {
      key: 'operator',
      type: 'enum',
      def: 'auto',
      values: ['auto', 'handwheel', 'lever', 'actuator'],
      help: 'auto: handwheel for gate/globe, lever for ball/butterfly',
    },
    colorParam('#dc2626'),
  ],
  build(p) {
    const d = num(p, 'pipeDiameter');
    const type = str(p, 'valveType');
    const wafer = type === 'butterfly';
    const half = wafer ? d * 0.45 : d * 1.25;
    const cy = d * 1.2;
    const finish = { color: str(p, 'color'), metal: 0.3, rough: 0.5 };
    const body = merge(
      xf(cylinderX(d * 0.5, half * 2, 24), { at: [-half, 0, 0] }),
      wafer
        ? xf(cylinderX(d * 0.85, d * 0.5, 24), { at: [-d * 0.25, 0, 0] })
        : sphere(d * (type === 'ball' ? 0.8 : 0.7), 0, 180, 24),
    );
    const flanges = merge(
      xf(cylinderX(d * 0.95, d * 0.18, 24), { at: [-half, 0, 0] }),
      xf(cylinderX(d * 0.95, d * 0.18, 24), { at: [half - d * 0.18, 0, 0] }),
    );
    const rising = type === 'gate' || type === 'globe';
    const bonnetH = rising ? d * 1.6 : d * 0.9;
    const bonnet = merge(
      cylinder(d * (rising ? 0.35 : 0.2), bonnetH, d * 0.25, 20),
      cylinder(d * 0.05, bonnetH + d * (rising ? 0.6 : 0.2), d * 0.05, 12),
    );
    const top = cy + d * 0.5 + bonnetH + d * (rising ? 0.6 : 0.2);
    let operator = str(p, 'operator');
    if (operator === 'auto') operator = rising ? 'handwheel' : 'lever';
    const children = [
      part('Body', body, finish, [0, cy, 0]),
      part('Flanges', flanges, finish, [0, cy, 0]),
      part('Bonnet', bonnet, STEEL, [0, cy + d * 0.5, 0]),
    ];
    const motions: EquipmentMotion[] = [];
    if (operator === 'handwheel') {
      const spokes = merge(
        box(d * 1.8, d * 0.05, d * 0.06),
        box(d * 0.06, d * 0.05, d * 1.8),
        cylinder(d * 0.12, d * 0.1, d * 0.12, 16),
      );
      children.push(
        part(
          'Handwheel',
          merge(torus(d * 0.9, d * 0.06, 40, 10), spokes),
          DARK,
          [0, top, 0],
        ),
      );
      motions.push({
        part: 'Handwheel',
        motion: 'spin',
        axis: 'y',
        note: 'turns while the valve travels',
      });
    } else if (operator === 'lever') {
      children.push(
        part(
          'Lever',
          xf(box(d * 3, d * 0.08, d * 0.2), { at: [d * 1.4, 0, 0] }),
          DARK,
          [0, top, 0],
        ),
      );
      motions.push({
        part: 'Lever',
        motion: 'angle',
        axis: 'y',
        limits: [0, 90],
        note: '0 = open (along the pipe), 90 = closed',
      });
    } else {
      const actuator = merge(
        xf(box(d * 1.6, d * 0.9, d * 0.9), { at: [0, d * 0.45, 0] }),
        xf(cylinderX(d * 0.4, d * 2.4, 24), { at: [-d * 1.2, d * 0.45, 0] }),
      );
      children.push(
        part('Actuator', actuator, MOTOR_BLUE, [0, top - d * 0.15, 0]),
        part(
          'Indicator',
          merge(
            cylinder(d * 0.25, d * 0.08, d * 0.25, 20),
            xf(box(d * 0.45, d * 0.1, d * 0.08), { at: [0, d * 0.05, 0] }),
          ),
          { color: '#facc15' },
          [0, top + d * 0.75, 0],
        ),
      );
      motions.push({
        part: 'Indicator',
        motion: 'angle',
        axis: 'y',
        limits: [0, 90],
        note: 'position indicator: 0 open, 90 closed',
      });
    }
    return {
      root: part('Valve', undefined, {}, undefined, children),
      motions,
      ports: [
        { name: 'inlet', at: [-half, cy, 0], dir: [-1, 0, 0] },
        { name: 'outlet', at: [half, cy, 0], dir: [1, 0, 0] },
      ],
    };
  },
};
export const VALVE_KINDS: EquipmentKind[] = [valve];
