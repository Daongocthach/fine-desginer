import {
  colorParam,
  DARK,
  num,
  part,
  STEEL,
  str,
  type EquipmentEffect,
  type EquipmentKind,
  type EquipmentNode,
} from './equipment-types';
import { box, cylinder, cylinderZ, merge, sphere, xf } from './mesh';

/** Stack lamps top-down: signal key, lit colour, colour when off. */
const LAMPS = [
  { key: 'red', name: 'RedLamp', on: '#ef4444', off: '#7f1d1d' },
  { key: 'amber', name: 'AmberLamp', on: '#f59e0b', off: '#78350f' },
  { key: 'green', name: 'GreenLamp', on: '#22c55e', off: '#14532d' },
  { key: 'blue', name: 'BlueLamp', on: '#3b82f6', off: '#1e3a8a' },
  { key: 'white', name: 'WhiteLamp', on: '#f8fafc', off: '#9ca3af' },
];

const stackLight: EquipmentKind = {
  kind: 'stack_light',
  category: 'electrical',
  summary:
    'Signal tower (stack light) on a floor base. Parts: Base, Pole, then lamps top-down RedLamp, AmberLamp, GreenLamp, BlueLamp?, WhiteLamp? (each lights up), Cap',
  params: [
    {
      key: 'lamps',
      type: 'number',
      def: 3,
      min: 3,
      max: 5,
      help: 'Lamps: 3 red/amber/green, 4 + blue, 5 + white',
    },
    {
      key: 'diameter',
      type: 'number',
      def: 0.07,
      min: 0.03,
      max: 0.3,
      help: 'Lamp diameter m',
    },
    {
      key: 'poleHeight',
      type: 'number',
      def: 0.3,
      min: 0.02,
      max: 3,
      help: 'Pole height under the lamps m',
    },
  ],
  build(p) {
    const r = num(p, 'diameter') / 2;
    const count = Math.round(num(p, 'lamps'));
    const pole = num(p, 'poleHeight');
    const lampH = r * 1.6;
    const gap = r * 0.12;
    const baseH = r * 0.5;
    const y0 = baseH + pole;
    const lamps = LAMPS.slice(0, count);
    const children: EquipmentNode[] = [
      part('Base', cylinder(r * 1.5, baseH, r * 1.3, 24), DARK),
      part('Pole', cylinder(r * 0.3, pole, r * 0.3, 12), STEEL, [0, baseH, 0]),
    ];
    const effects: EquipmentEffect[] = [];
    // Bottom-up: the last colour sits on the pole.
    lamps
      .slice()
      .reverse()
      .forEach((lamp, k) => {
        children.push(
          part(
            lamp.name,
            merge(
              cylinder(r, lampH, r, 24),
              xf(cylinder(r * 1.02, gap, r * 1.02, 24), { at: [0, -gap, 0] }),
            ),
            { color: lamp.off, metal: 0, rough: 0.3, opacity: 0.9 },
            [0, y0 + gap + k * (lampH + gap), 0],
          ),
        );
        effects.unshift({
          part: lamp.name,
          effect: 'light',
          color: lamp.on,
          key: lamp.key,
          note: `${lamp.key} lamp on/off`,
        });
      });
    const top = y0 + count * (lampH + gap) + gap;
    children.push(
      part(
        'Cap',
        merge(
          cylinder(r, r * 0.3, r * 0.9, 24),
          xf(sphere(r * 0.9, 0, 90, 24), {
            scale: [1, 0.3, 1],
            at: [0, r * 0.3, 0],
          }),
        ),
        DARK,
        [0, top, 0],
      ),
    );
    return {
      root: part('StackLight', undefined, {}, undefined, children),
      motions: [],
      effects,
    };
  },
};

const sensor: EquipmentKind = {
  kind: 'sensor',
  category: 'electrical',
  summary:
    'Process transmitter (pressure/temperature/level) on a stem, display facing +Z. Parts: Stem, Housing, Display (status light). Port process (stem bottom)',
  params: [
    {
      key: 'stemLength',
      type: 'number',
      def: 0.2,
      min: 0.02,
      max: 3,
      help: 'Stem length m',
    },
    {
      key: 'size',
      type: 'number',
      def: 0.12,
      min: 0.04,
      max: 0.6,
      help: 'Housing diameter m',
    },
    colorParam('#2563eb', 'Housing colour'),
  ],
  build(p) {
    const stem = num(p, 'stemLength');
    const r = num(p, 'size') / 2;
    const depth = r * 1.2;
    const cy = stem + r;
    return {
      root: part('Sensor', undefined, {}, undefined, [
        part(
          'Stem',
          merge(
            cylinder(r * 0.35, r * 0.15, r * 0.35, 20),
            cylinder(r * 0.15, stem, r * 0.15, 16),
            xf(box(r * 0.5, r * 0.3, r * 0.5), { at: [0, stem * 0.6, 0] }),
          ),
          STEEL,
        ),
        part(
          'Housing',
          merge(
            xf(cylinderZ(r, depth, 28), { at: [0, 0, -depth / 2] }),
            xf(cylinderZ(r * 0.3, r * 0.6, 16), {
              rotate: [0, 90, 0],
              at: [r * 0.8, 0, 0],
            }),
          ),
          { color: str(p, 'color'), metal: 0.3, rough: 0.5 },
          [0, cy, 0],
        ),
        part(
          'Display',
          cylinderZ(r * 0.7, r * 0.08, 28),
          { color: '#0f172a', metal: 0, rough: 0.2 },
          [0, cy, depth / 2],
        ),
      ]),
      motions: [],
      effects: [
        {
          part: 'Display',
          effect: 'light',
          color: '#22c55e',
          key: 'status',
          note: 'display / status light',
        },
      ],
      ports: [{ name: 'process', at: [0, 0, 0], dir: [0, -1, 0] }],
    };
  },
};

export const ELECTRICAL_KINDS: EquipmentKind[] = [stackLight, sensor];
