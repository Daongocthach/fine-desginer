import {
  colorParam,
  flag,
  MOTOR_BLUE,
  num,
  part,
  STEEL,
  str,
  type EquipmentKind,
  type EquipmentMotion,
  type EquipmentNode,
} from './equipment-types';
import { box, cylinderZ, merge, xf, type Mesh } from './mesh';

const conveyor: EquipmentKind = {
  kind: 'conveyor',
  category: 'conveying',
  summary:
    'Belt or roller conveyor along X, flow to +X. Parts: Frame, Legs, Drive (motor at +X), Belt + DrivePulley/TailPulley (spin about z) or Rollers/Roller1..n (each spins about z), Load? (box on the belt, moves along x)',
  params: [
    {
      key: 'length',
      type: 'number',
      def: 4,
      min: 0.5,
      max: 60,
      help: 'Length m',
    },
    {
      key: 'width',
      type: 'number',
      def: 0.6,
      min: 0.15,
      max: 3,
      help: 'Belt width m',
    },
    {
      key: 'height',
      type: 'number',
      def: 0.8,
      min: 0.2,
      max: 4,
      help: 'Belt top height m',
    },
    {
      key: 'type',
      type: 'enum',
      def: 'belt',
      values: ['belt', 'roller'],
      help: 'belt or roller',
    },
    {
      key: 'load',
      type: 'boolean',
      def: true,
      help: 'Box on the belt that can travel',
    },
    colorParam('#1f2937', 'Belt colour'),
    { key: 'frameColor', type: 'color', def: '#9ca3af', help: 'Frame colour' },
  ],
  build(p) {
    const [length, width, height] = [
      num(p, 'length'),
      num(p, 'width'),
      num(p, 'height'),
    ];
    const half = length / 2;
    const roll = Math.min(0.06, width * 0.12);
    const axisY = height - roll;
    const frame = { color: str(p, 'frameColor'), metal: 0.5, rough: 0.45 };
    const rail = (z: number) =>
      xf(box(length, roll * 2.4, 0.03), { at: [0, axisY, z] });
    const legs: Mesh[] = [];
    const bays = Math.max(1, Math.ceil(length / 2.5));
    for (let k = 0; k <= bays; k++)
      for (const z of [-1, 1])
        legs.push(
          xf(box(0.05, axisY - roll, 0.05), {
            at: [
              -half * 0.95 + (k * length * 0.95) / bays,
              (axisY - roll) / 2,
              z * (width / 2 + 0.015),
            ],
          }),
        );
    const roller = (r: number) =>
      xf(cylinderZ(r, width, 20), { at: [0, 0, -width / 2] });
    const children: EquipmentNode[] = [
      part(
        'Frame',
        merge(rail(width / 2 + 0.015), rail(-width / 2 - 0.015)),
        frame,
      ),
      part('Legs', merge(...legs), frame),
      part(
        'Drive',
        merge(
          xf(cylinderZ(roll * 2.4, width * 0.6), { at: [0, 0, 0] }),
          xf(box(roll * 4, roll * 4, roll * 3), { at: [0, 0, -roll * 1.5] }),
        ),
        MOTOR_BLUE,
        [half, axisY - roll * 4, width / 2 + 0.03],
      ),
    ];
    const motions: EquipmentMotion[] = [];
    if (str(p, 'type') === 'roller') {
      const count = Math.min(
        40,
        Math.max(2, Math.floor(length / (roll * 3.5))),
      );
      const rollers = Array.from({ length: count }, (_, k) =>
        part(
          `Roller${k + 1}`,
          merge(
            roller(roll),
            xf(box(roll * 0.4, roll * 0.4, width * 1.02), {
              at: [0, roll * 0.8, 0],
            }),
          ),
          STEEL,
          [-half + roll + (k * (length - roll * 2)) / (count - 1), 0, 0],
        ),
      );
      children.push(part('Rollers', undefined, {}, [0, axisY, 0], rollers));
      for (const item of rollers)
        motions.push({
          part: item.name,
          motion: 'spin',
          axis: 'z',
          note: 'roller (negative spin carries goods to +X)',
        });
    } else {
      const pulley = (name: string, x: number) =>
        part(
          name,
          merge(
            roller(roll),
            xf(box(roll * 0.4, roll * 0.4, width * 1.02), {
              at: [0, roll * 0.8, 0],
            }),
          ),
          STEEL,
          [x, axisY, 0],
        );
      children.push(
        part(
          'Belt',
          merge(
            xf(box(length - roll * 2, 0.01, width), {
              at: [0, axisY + roll, 0],
            }),
            xf(box(length - roll * 2, 0.01, width), {
              at: [0, axisY - roll, 0],
            }),
          ),
          { color: str(p, 'color'), metal: 0, rough: 0.9 },
        ),
        pulley('DrivePulley', half - roll),
        pulley('TailPulley', -half + roll),
      );
      motions.push(
        {
          part: 'DrivePulley',
          motion: 'spin',
          axis: 'z',
          note: 'head pulley (negative spin carries goods to +X)',
        },
        {
          part: 'TailPulley',
          motion: 'spin',
          axis: 'z',
          note: 'tail pulley',
        },
      );
    }
    if (flag(p, 'load')) {
      const size = Math.min(width * 0.6, 0.4);
      children.push(
        part(
          'Load',
          xf(box(size, size * 0.7, size), { at: [0, size * 0.35, 0] }),
          { color: '#b45309', rough: 0.8 },
          [-half + size, height + 0.005, 0],
        ),
      );
      motions.push({
        part: 'Load',
        motion: 'move',
        axis: 'x',
        limits: [0, length - size * 2],
        note: 'box travelling along the conveyor',
      });
    }
    return {
      root: part('Conveyor', undefined, {}, undefined, children),
      motions,
      ports: [
        { name: 'infeed', at: [-half, height, 0], dir: [-1, 0, 0] },
        { name: 'discharge', at: [half, height, 0], dir: [1, 0, 0] },
      ],
    };
  },
};

export const CONVEYOR_KINDS: EquipmentKind[] = [conveyor];
