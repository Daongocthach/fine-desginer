import {
  colorParam,
  DARK,
  flag,
  MOTOR_BLUE,
  num,
  part,
  STEEL,
  str,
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

/** Legs just outside a vertical shell of radius `r`, from the floor to `top`. */
function legs(count: number, r: number, top: number, size: number): Mesh {
  const out: Mesh[] = [];
  const at = r + size / 2;
  for (let k = 0; k < count; k++) {
    const angle = ((k + 0.5) / count) * Math.PI * 2;
    const [x, z] = [Math.sin(angle) * at, Math.cos(angle) * at];
    out.push(
      xf(box(size, top, size), { at: [x, top / 2, z] }),
      xf(box(size * 2.2, size * 0.25, size * 2.2), {
        at: [x, size * 0.125, z],
      }),
    );
  }
  return merge(...out);
}

/** Cage-less ladder on the -X side of a shell, from y0 to y1. */
function ladder(r: number, y0: number, y1: number): Mesh {
  const x = -(r + 0.18);
  const parts: Mesh[] = [
    xf(box(0.04, y1 - y0, 0.04), { at: [x, (y0 + y1) / 2, 0.2] }),
    xf(box(0.04, y1 - y0, 0.04), { at: [x, (y0 + y1) / 2, -0.2] }),
  ];
  for (let y = y0 + 0.3; y < y1; y += 0.3)
    parts.push(xf(box(0.03, 0.03, 0.4), { at: [x, y, 0] }));
  return merge(...parts);
}

/** Pipe stub with a flange, along +Z from `at`. */
function nozzleZ(radius: number, length: number, at: [number, number, number]) {
  return merge(
    xf(cylinderZ(radius, length, 20), { at }),
    xf(cylinderZ(radius * 1.6, length * 0.12, 20), {
      at: [at[0], at[1], at[2] + length * 0.88],
    }),
  );
}

/** Vertical nozzle with a flange, up from `at`. */
function nozzleY(radius: number, length: number, at: [number, number, number]) {
  return merge(
    xf(cylinder(radius, length, radius, 20), { at }),
    xf(cylinder(radius * 1.6, length * 0.12, radius * 1.6, 20), {
      at: [at[0], at[1] + length * 0.88, at[2]],
    }),
  );
}

/** Ends of a vertical vessel: dished (2:1 ellipsoidal), cone or flat. */
function heads(head: string, r: number, depth: number) {
  if (head === 'flat')
    return {
      top: cylinder(r * 1.02, depth),
      bottom: xf(cylinder(r * 1.02, depth), { at: [0, -depth, 0] }),
    };
  if (head === 'cone')
    return {
      top: cylinder(r, depth, r * 0.08),
      bottom: xf(cylinder(r * 0.08, depth, r), { at: [0, -depth, 0] }),
    };
  const scale: [number, number, number] = [1, depth / r, 1];
  return {
    top: xf(sphere(r, 0, 90), { scale }),
    bottom: xf(sphere(r, 90, 180), { scale }),
  };
}

const vesselParams = (diameter: number, height: number) =>
  [
    {
      key: 'diameter',
      type: 'number',
      def: diameter,
      min: 0.2,
      max: 30,
      help: 'Shell diameter m',
    },
    {
      key: 'height',
      type: 'number',
      def: height,
      min: 0.2,
      max: 60,
      help: 'Straight shell height m',
    },
    {
      key: 'legs',
      type: 'number',
      def: 4,
      min: 0,
      max: 8,
      help: 'Legs (0 = skirt on the floor)',
    },
    {
      key: 'legHeight',
      type: 'number',
      def: 0.6,
      min: 0,
      max: 10,
      help: 'Clearance under the vessel m',
    },
  ] as const;

const tank: EquipmentKind = {
  kind: 'tank',
  summary:
    'Vertical storage tank/vessel. Parts: Shell, TopHead, BottomHead, Legs|Skirt, Nozzles, Ladder?, Manway?',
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
    const children = [
      part('Shell', cylinder(r, height), finish, [0, shellY, 0]),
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
          nozzleZ(pipe, 0.25, [
            0,
            shellY + Math.min(0.25, height * 0.1),
            r - 0.02,
          ]),
          nozzleZ(pipe * 0.8, 0.2, [r * 0.5, shellY + height * 0.85, r * 0.8]),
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
    };
  },
};

const silo: EquipmentKind = {
  kind: 'silo',
  summary:
    'Silo / hopper bin on legs. Parts: Shell, Roof, Hopper, Outlet, Legs, Ladder?',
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
    };
  },
};

const mixer: EquipmentKind = {
  kind: 'mixer',
  summary:
    'Mixing tank with a top-entry agitator. Parts: Shell, BottomHead, Cover, Legs, Drive (motor+gearbox), Agitator (spins about y; inside the shell: lower Shell opacity to show it)',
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
      part('Drive', drive, MOTOR_BLUE, [0, top + 0.04, 0]),
      part('Agitator', merge(...impeller), STEEL, [0, hubY, 0]),
    ];
    const motions: EquipmentMotion[] = [
      { part: 'Agitator', motion: 'spin', axis: 'y', note: 'shaft + impeller' },
    ];
    return { root: part('Mixer', undefined, {}, undefined, children), motions };
  },
};

const heatExchanger: EquipmentKind = {
  kind: 'heat_exchanger',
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
    };
  },
};

export const PROCESS_KINDS: EquipmentKind[] = [
  tank,
  silo,
  mixer,
  heatExchanger,
];
