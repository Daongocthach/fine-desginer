import {
  colorParam,
  DARK,
  flag,
  MOTOR_BLUE,
  num,
  part,
  STEEL,
  str,
  LIQUID,
  type EquipmentEffect,
  type EquipmentKind,
  type EquipmentMotion,
} from './equipment-types';
import {
  box,
  cylinder,
  cylinderX,
  cylinderZ,
  merge,
  sphere,
  torus,
  xf,
  type Mesh,
} from './mesh';
import {
  heads,
  ladder,
  legs,
  liquid,
  nozzleY,
  nozzleZ,
  vesselParams,
} from './vessel-parts';

/** Level signal of the `Liquid` part every vessel has. */
const LEVEL: EquipmentEffect[] = [
  {
    part: 'Liquid',
    effect: 'level',
    note: 'fill height 0–100 % (lower Shell opacity to see it)',
  },
];

const tank: EquipmentKind = {
  kind: 'tank',
  category: 'process',
  summary:
    'Vertical storage tank/vessel. Parts: Shell, TopHead, BottomHead, Legs|Skirt, Nozzles, Liquid (level), Ladder?, Manway?',
  params: [
    ...vesselParams(1.6, 2.4),
    {
      key: 'head',
      type: 'enum',
      def: 'dished',
      values: ['dished', 'cone', 'flat'],
      help: 'Head shape',
    },
    { key: 'ladder', type: 'boolean', def: false, help: 'Ladder on the back' },
    colorParam('#d1d5db'),
  ],
  build(p) {
    const r = num(p, 'diameter') / 2;
    const height = num(p, 'height');
    const count = Math.round(num(p, 'legs'));
    const headDepth =
      str(p, 'head') === 'flat'
        ? 0.03
        : r * (str(p, 'head') === 'cone' ? 0.6 : 0.5);
    const shellY = (count ? num(p, 'legHeight') : 0) + headDepth;
    const top = shellY + height;
    const finish = { color: str(p, 'color'), metal: 0.5, rough: 0.35 };
    const ends = heads(str(p, 'head'), r, headDepth);
    const pipe = Math.max(0.025, r * 0.08);
    const outletY = shellY + Math.min(0.25, height * 0.1);
    const inlet: [number, number, number] = [
      r * 0.5,
      shellY + height * 0.85,
      r * 0.8,
    ];
    const children = [
      part('Shell', cylinder(r, height), finish, [0, shellY, 0]),
      part(
        'Liquid',
        liquid(str(p, 'head'), r * 0.98, headDepth * 0.98, height),
        LIQUID,
        [0, shellY - headDepth * 0.98, 0],
      ),
      part('TopHead', ends.top, finish, [0, top, 0]),
      part('BottomHead', ends.bottom, finish, [0, shellY, 0]),
      count
        ? part(
            'Legs',
            legs(
              count,
              r,
              shellY + Math.min(height * 0.25, 0.6),
              Math.max(0.04, r * 0.08),
            ),
            STEEL,
          )
        : part('Skirt', cylinder(r, shellY), finish),
      part(
        'Nozzles',
        merge(
          nozzleY(pipe, headDepth + 0.2, [0, top, 0]),
          nozzleZ(pipe, 0.25, [0, outletY, r - 0.02]),
          nozzleZ(pipe * 0.8, 0.2, inlet),
        ),
        STEEL,
      ),
    ];
    if (flag(p, 'ladder'))
      children.push(part('Ladder', ladder(r, 0, top + headDepth), DARK));
    if (height > 1.4 && r > 0.4)
      children.push(
        part(
          'Manway',
          merge(
            xf(cylinderZ(0.2, 0.16, 28), {
              at: [-r * 0.5, shellY + 0.6, r * 0.8],
            }),
            xf(cylinderZ(0.25, 0.04, 28), {
              at: [-r * 0.5, shellY + 0.6, r * 0.8 + 0.16],
            }),
          ),
          finish,
        ),
      );
    return {
      root: part('Tank', undefined, {}, undefined, children),
      motions: [],
      effects: LEVEL,
      ports: [
        { name: 'top', at: [0, top + headDepth + 0.2, 0], dir: [0, 1, 0] },
        { name: 'outlet', at: [0, outletY, r + 0.23], dir: [0, 0, 1] },
        {
          name: 'inlet',
          at: [inlet[0], inlet[1], inlet[2] + 0.2],
          dir: [0, 0, 1],
        },
      ],
    };
  },
};

const silo: EquipmentKind = {
  kind: 'silo',
  category: 'process',
  summary:
    'Silo / hopper bin on legs. Parts: Shell, Roof, Hopper, Outlet, Legs, Liquid (fill level), Ladder?',
  params: [
    {
      key: 'diameter',
      type: 'number',
      def: 3,
      min: 0.3,
      max: 30,
      help: 'Diameter m',
    },
    {
      key: 'height',
      type: 'number',
      def: 6,
      min: 0.3,
      max: 60,
      help: 'Cylinder height m',
    },
    {
      key: 'hopperHeight',
      type: 'number',
      def: 2,
      min: 0,
      max: 30,
      help: 'Cone bottom height m (0 = flat)',
    },
    {
      key: 'clearance',
      type: 'number',
      def: 1.2,
      min: 0,
      max: 20,
      help: 'Height of the outlet above the floor m',
    },
    { key: 'legs', type: 'number', def: 4, min: 3, max: 12, help: 'Legs' },
    { key: 'ladder', type: 'boolean', def: true, help: 'Ladder on the back' },
    colorParam('#e5e7eb'),
  ],
  build(p) {
    const r = num(p, 'diameter') / 2;
    const hopper = num(p, 'hopperHeight');
    const outletR = Math.max(0.08, r * 0.1);
    const base = num(p, 'clearance') + 0.3;
    const shellY = base + hopper;
    const top = shellY + num(p, 'height');
    const finish = { color: str(p, 'color'), metal: 0.5, rough: 0.4 };
    const children = [
      part('Shell', cylinder(r, num(p, 'height')), finish, [0, shellY, 0]),
      part(
        'Liquid',
        merge(
          ...(hopper ? [cylinder(outletR * 0.95, hopper, r * 0.98)] : []),
          xf(cylinder(r * 0.98, num(p, 'height')), { at: [0, hopper, 0] }),
        ),
        LIQUID,
        [0, base, 0],
      ),
      part('Roof', cylinder(r * 1.02, r * 0.3, r * 0.08), finish, [0, top, 0]),
      part(
        'Hopper',
        hopper ? cylinder(outletR, hopper, r) : cylinder(r, 0.03),
        finish,
        [0, base, 0],
      ),
      part('Outlet', cylinder(outletR, 0.3), STEEL, [0, base - 0.3, 0]),
      part(
        'Legs',
        legs(
          Math.round(num(p, 'legs')),
          r,
          shellY + 0.4,
          Math.max(0.06, r * 0.07),
        ),
        STEEL,
      ),
    ];
    if (flag(p, 'ladder'))
      children.push(part('Ladder', ladder(r, 0, top + r * 0.2), DARK));
    return {
      root: part('Silo', undefined, {}, undefined, children),
      motions: [],
      effects: LEVEL,
      ports: [{ name: 'outlet', at: [0, base - 0.3, 0], dir: [0, -1, 0] }],
    };
  },
};

const mixer: EquipmentKind = {
  kind: 'mixer',
  category: 'process',
  summary:
    'Mixing tank with a top-entry agitator. Parts: Shell, BottomHead, Cover, Legs, Drive (motor+gearbox), Liquid (level), Agitator (spins about y; inside the shell: lower Shell opacity to show it)',
  params: [
    ...vesselParams(1.6, 1.8),
    {
      key: 'blades',
      type: 'number',
      def: 3,
      min: 2,
      max: 8,
      help: 'Impeller blades',
    },
    colorParam('#d1d5db'),
  ],
  build(p) {
    const r = num(p, 'diameter') / 2;
    const height = num(p, 'height');
    const count = Math.round(num(p, 'legs'));
    const headDepth = r * 0.5;
    const shellY = (count ? num(p, 'legHeight') : 0) + headDepth;
    const top = shellY + height;
    const finish = { color: str(p, 'color'), metal: 0.5, rough: 0.35 };
    const hubY = shellY + height * 0.25;
    const blades = Math.round(num(p, 'blades'));
    const blade = box(r * 0.55, r * 0.06, r * 0.16);
    const impeller: Mesh[] = [
      cylinder(r * 0.05, top + 0.05 - hubY),
      xf(cylinder(r * 0.1, r * 0.12), { at: [0, -r * 0.06, 0] }),
    ];
    for (let k = 0; k < blades; k++)
      impeller.push(
        xf(xf(blade, { rotate: [30, 0, 0], at: [r * 0.37, 0, 0] }), {
          rotate: [0, (360 / blades) * k, 0],
        }),
      );
    const drive = merge(
      xf(box(r * 0.6, r * 0.35, r * 0.6), { at: [0, r * 0.175, 0] }),
      xf(cylinder(r * 0.22, r * 0.6), { at: [0, r * 0.35, 0] }),
      xf(cylinder(r * 0.24, r * 0.06), { at: [0, r * 0.95, 0] }),
    );
    const children = [
      part('Shell', cylinder(r, height), finish, [0, shellY, 0]),
      part(
        'BottomHead',
        xf(sphere(r, 90, 180), { scale: [1, 0.5, 1] }),
        finish,
        [0, shellY, 0],
      ),
      part('Cover', cylinder(r * 1.04, 0.04), finish, [0, top, 0]),
      count
        ? part(
            'Legs',
            legs(
              count,
              r,
              shellY + Math.min(height * 0.25, 0.6),
              Math.max(0.04, r * 0.08),
            ),
            STEEL,
          )
        : part('Skirt', cylinder(r, shellY), finish),
      part(
        'Liquid',
        liquid('dished', r * 0.98, headDepth * 0.98, height),
        LIQUID,
        [0, shellY - headDepth * 0.98, 0],
      ),
      part('Drive', drive, MOTOR_BLUE, [0, top + 0.04, 0]),
      part('Agitator', merge(...impeller), STEEL, [0, hubY, 0]),
    ];
    const motions: EquipmentMotion[] = [
      { part: 'Agitator', motion: 'spin', axis: 'y', note: 'shaft + impeller' },
    ];
    return {
      root: part('Mixer', undefined, {}, undefined, children),
      motions,
      effects: LEVEL,
    };
  },
};

const heatExchanger: EquipmentKind = {
  kind: 'heat_exchanger',
  category: 'process',
  summary:
    'Horizontal shell-and-tube heat exchanger along X. Parts: Shell, FrontHead, RearHead, Flanges, Saddles, Nozzles',
  params: [
    {
      key: 'length',
      type: 'number',
      def: 3,
      min: 0.3,
      max: 30,
      help: 'Shell length m',
    },
    {
      key: 'diameter',
      type: 'number',
      def: 0.6,
      min: 0.1,
      max: 5,
      help: 'Shell diameter m',
    },
    colorParam('#cbd5e1'),
  ],
  build(p) {
    const r = num(p, 'diameter') / 2;
    const length = num(p, 'length');
    const cy = r + Math.max(0.25, r * 0.6);
    const half = length / 2;
    const finish = { color: str(p, 'color'), metal: 0.5, rough: 0.35 };
    const head = (sign: number) =>
      merge(
        xf(cylinderX(r, r * 0.6), { at: [sign > 0 ? 0 : -r * 0.6, 0, 0] }),
        xf(sphere(r, 0, 90), {
          scale: [1, 0.5, 1],
          rotate: [0, 0, -90 * sign],
          at: [sign * r * 0.6, 0, 0],
        }),
      );
    const flange = (x: number) =>
      xf(torus(r * 1.04, r * 0.07, 32, 8), {
        rotate: [0, 0, 90],
        at: [x, 0, 0],
      });
    const saddle = (x: number) =>
      xf(box(r * 0.25, cy - r * 0.4, r * 1.6), {
        at: [x, (cy - r * 0.4) / 2, 0],
      });
    const pipe = Math.max(0.03, r * 0.22);
    const children = [
      part('Shell', xf(cylinderX(r, length), { at: [-half, 0, 0] }), finish, [
        0,
        cy,
        0,
      ]),
      part('FrontHead', head(-1), finish, [-half, cy, 0]),
      part('RearHead', head(1), finish, [half, cy, 0]),
      part('Flanges', merge(flange(-half), flange(half)), STEEL, [0, cy, 0]),
      part('Saddles', merge(saddle(-length * 0.3), saddle(length * 0.3)), DARK),
      part(
        'Nozzles',
        merge(
          nozzleY(pipe, r * 0.5, [-length * 0.35, cy + r * 0.8, 0]),
          xf(nozzleY(pipe, r * 0.5, [0, 0, 0]), {
            rotate: [180, 0, 0],
            at: [length * 0.35, cy - r * 0.8, 0],
          }),
          nozzleY(pipe, r * 0.5, [-half - r * 0.3, cy + r * 0.8, 0]),
          nozzleY(pipe, r * 0.5, [half + r * 0.3, cy + r * 0.8, 0]),
        ),
        STEEL,
      ),
    ];
    return {
      root: part('HeatExchanger', undefined, {}, undefined, children),
      motions: [],
      ports: [
        {
          name: 'shellin',
          at: [-length * 0.35, cy + r * 1.3, 0],
          dir: [0, 1, 0],
        },
        {
          name: 'shellout',
          at: [length * 0.35, cy - r * 1.3, 0],
          dir: [0, -1, 0],
        },
        {
          name: 'tubein',
          at: [-half - r * 0.3, cy + r * 1.3, 0],
          dir: [0, 1, 0],
        },
        {
          name: 'tubeout',
          at: [half + r * 0.3, cy + r * 1.3, 0],
          dir: [0, 1, 0],
        },
      ],
    };
  },
};

export const PROCESS_KINDS: EquipmentKind[] = [
  tank,
  silo,
  mixer,
  heatExchanger,
];
