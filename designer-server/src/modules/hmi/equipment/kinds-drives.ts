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
  type EquipmentNode,
} from './equipment-types';
import {
  box,
  cylinder,
  cylinderX,
  cylinderZ,
  merge,
  sphere,
  tube,
  xf,
  type Mesh,
} from './mesh';

/**
 * Motor housing along X from x = 0 to `length` (shaft end at +X), axis at
 * height `axisY`: finned body, fan cover at -X, feet and terminal box.
 */
function motorHousing(r: number, length: number, axisY: number): Mesh {
  const fin = xf(box(length * 0.9, r * 0.12, r * 0.05), { at: [0, r, 0] });
  const fins: Mesh[] = [];
  for (let k = 0; k < 8; k++)
    fins.push(
      xf(fin, { rotate: [k * 22.5 - 78.75, 0, 0], at: [length / 2, axisY, 0] }),
    );
  return merge(
    xf(cylinderX(r, length), { at: [0, axisY, 0] }),
    ...fins,
    xf(cylinderX(r * 0.95, length * 0.25), { at: [-length * 0.25, axisY, 0] }),
    // Two foot rails under the frame.
    ...[-1, 1].map((side) =>
      xf(box(length * 0.8, axisY - r * 0.5, r * 0.28), {
        at: [length / 2, (axisY - r * 0.5) / 2, side * r * 0.62],
      }),
    ),
    xf(box(r * 0.7, r * 0.45, r * 0.7), {
      at: [length * 0.45, axisY + r * 1.05, 0],
    }),
  );
}

/** Shaft end with a coupling half and bolts, so a spin shows. Origin on the axis. */
function couplingHub(r: number, length: number): Mesh {
  const bolts: Mesh[] = [];
  for (let k = 0; k < 4; k++) {
    const angle = (k / 4) * Math.PI * 2 + Math.PI / 4;
    bolts.push(
      xf(cylinderX(r * 0.12, r * 0.15, 10), {
        at: [length, Math.sin(angle) * r * 0.65, Math.cos(angle) * r * 0.65],
      }),
    );
  }
  return merge(
    cylinderX(r * 0.3, length * 0.6, 16),
    xf(cylinderX(r, length * 0.4, 28), { at: [length * 0.6, 0, 0] }),
    xf(box(length * 0.4, r * 0.25, r * 0.25), {
      at: [length * 0.8, r * 0.9, 0],
    }),
    ...bolts,
  );
}

function motorMotions(name: string): EquipmentMotion[] {
  return [
    {
      part: name,
      motion: 'spin',
      axis: 'x',
      note: 'shaft/coupling turns with the motor',
    },
  ];
}

const motor: EquipmentKind = {
  kind: 'motor',
  category: 'drives',
  summary:
    'Foot-mounted electric motor, shaft along +X. Parts: Housing, Shaft (spins about x)',
  params: [
    {
      key: 'diameter',
      type: 'number',
      def: 0.3,
      min: 0.05,
      max: 3,
      help: 'Frame diameter m',
    },
    {
      key: 'length',
      type: 'number',
      def: 0.45,
      min: 0.05,
      max: 5,
      help: 'Frame length m',
    },
    colorParam(MOTOR_BLUE.color),
  ],
  build(p) {
    const r = num(p, 'diameter') / 2;
    const length = num(p, 'length');
    const axisY = r * 1.25;
    const half = length / 2;
    const children = [
      part(
        'Housing',
        xf(motorHousing(r, length, axisY), { at: [-half, 0, 0] }),
        { ...MOTOR_BLUE, color: str(p, 'color') },
      ),
      part('Shaft', couplingHub(r * 0.55, r * 0.6), STEEL, [half, axisY, 0]),
    ];
    return {
      root: part('Motor', undefined, {}, undefined, children),
      motions: motorMotions('Shaft'),
    };
  },
};

const pump: EquipmentKind = {
  kind: 'pump',
  category: 'process',
  summary:
    'Centrifugal pump set on a baseplate, along X (motor at -X). Parts: Baseplate, Motor, Coupling (spins about x), Casing, Suction (+X end), Discharge (up)',
  params: [
    {
      key: 'size',
      type: 'number',
      def: 1,
      min: 0.2,
      max: 6,
      help: 'Scale; 1 ≈ 1.4 m long set',
    },
    colorParam('#2563eb', 'Pump casing colour'),
    { key: 'motorColor', type: 'color', def: '#1e40af', help: 'Motor colour' },
  ],
  build(p) {
    const s = num(p, 'size');
    const axisY = 0.36 * s;
    const pipe = 0.075 * s;
    const casing = merge(
      xf(cylinderX(0.09 * s, 0.3 * s), { at: [-0.13 * s, axisY, 0] }),
      xf(cylinderX(0.24 * s, 0.16 * s, 40), { at: [0.17 * s, axisY, 0] }),
      xf(box(0.3 * s, axisY - 0.12 * s, 0.22 * s), {
        at: [0.12 * s, (axisY - 0.12 * s) / 2 + 0.06 * s, 0],
      }),
    );
    const suction = merge(
      xf(cylinderX(pipe, 0.2 * s), { at: [0.33 * s, axisY, 0] }),
      xf(cylinderX(pipe * 1.7, 0.03 * s), { at: [0.5 * s, axisY, 0] }),
    );
    const discharge = merge(
      xf(cylinder(pipe * 0.85, 0.32 * s), { at: [0.25 * s, axisY, 0.12 * s] }),
      xf(cylinder(pipe * 1.5, 0.03 * s), {
        at: [0.25 * s, axisY + 0.32 * s, 0.12 * s],
      }),
    );
    const children = [
      part(
        'Baseplate',
        xf(box(1.4 * s, 0.06 * s, 0.5 * s), { at: [-0.1 * s, 0.03 * s, 0] }),
        DARK,
      ),
      part(
        'Motor',
        xf(motorHousing(0.15 * s, 0.5 * s, axisY - 0.06 * s), {
          at: [-0.75 * s, 0.06 * s, 0],
        }),
        { ...MOTOR_BLUE, color: str(p, 'motorColor') },
      ),
      part('Coupling', couplingHub(0.08 * s, 0.12 * s), STEEL, [
        -0.25 * s,
        axisY,
        0,
      ]),
      part('Casing', casing, {
        color: str(p, 'color'),
        metal: 0.3,
        rough: 0.5,
      }),
      part('Suction', suction, {
        color: str(p, 'color'),
        metal: 0.3,
        rough: 0.5,
      }),
      part('Discharge', discharge, {
        color: str(p, 'color'),
        metal: 0.3,
        rough: 0.5,
      }),
    ];
    return {
      root: part('Pump', undefined, {}, undefined, children),
      motions: motorMotions('Coupling'),
      ports: [
        { name: 'suction', at: [0.53 * s, axisY, 0], dir: [1, 0, 0] },
        {
          name: 'discharge',
          at: [0.25 * s, axisY + 0.35 * s, 0.12 * s],
          dir: [0, 1, 0],
        },
      ],
    };
  },
};

const fan: EquipmentKind = {
  kind: 'fan',
  category: 'drives',
  summary:
    'Axial fan / blower, air along +Z. Parts: Housing, Rotor (hub+blades, spins about z), Motor, Stand?',
  params: [
    {
      key: 'diameter',
      type: 'number',
      def: 1,
      min: 0.1,
      max: 10,
      help: 'Rotor diameter m',
    },
    { key: 'blades', type: 'number', def: 5, min: 2, max: 12, help: 'Blades' },
    {
      key: 'stand',
      type: 'boolean',
      def: true,
      help: 'On a floor stand (false: centred at the origin, for ducts/walls)',
    },
    colorParam('#64748b', 'Housing colour'),
  ],
  build(p) {
    const r = num(p, 'diameter') / 2;
    const depth = r * 0.6;
    const cy = flag(p, 'stand') ? r * 1.35 : 0;
    const blades = Math.round(num(p, 'blades'));
    const blade = xf(box(r * 0.3, r * 0.68, r * 0.02), {
      rotate: [0, 28, 0],
      at: [0, r * 0.56, 0],
    });
    const rotor: Mesh[] = [
      xf(sphere(r * 0.2, 0, 90, 24), {
        scale: [1, 0.8, 1],
        rotate: [90, 0, 0],
      }),
      xf(cylinderZ(r * 0.2, r * 0.18, 24), { at: [0, 0, -r * 0.18] }),
    ];
    for (let k = 0; k < blades; k++)
      rotor.push(xf(blade, { rotate: [0, 0, (360 / blades) * k] }));
    const children: EquipmentNode[] = [
      part(
        'Housing',
        xf(tube(r * 1.08, r * 1.02, depth, 48), {
          rotate: [90, 0, 0],
          at: [0, cy, -depth / 2],
        }),
        { color: str(p, 'color'), metal: 0.5, rough: 0.4 },
      ),
      part(
        'Rotor',
        merge(...rotor),
        { color: '#cbd5e1', metal: 0.6, rough: 0.35 },
        [0, cy, 0],
      ),
      part(
        'Motor',
        xf(cylinderZ(r * 0.24, r * 0.45, 24), { at: [0, cy, -r * 0.65] }),
        MOTOR_BLUE,
      ),
    ];
    if (flag(p, 'stand'))
      children.push(
        part(
          'Stand',
          merge(
            xf(box(r * 0.08, cy - r, r * 0.08), {
              at: [-r * 0.6, (cy - r) / 2 + r * 0.04, 0],
            }),
            xf(box(r * 0.08, cy - r, r * 0.08), {
              at: [r * 0.6, (cy - r) / 2 + r * 0.04, 0],
            }),
            xf(box(r * 1.6, r * 0.08, depth), { at: [0, r * 0.04, 0] }),
          ),
          DARK,
        ),
      );
    return {
      root: part('Fan', undefined, {}, undefined, children),
      motions: [
        {
          part: 'Rotor',
          motion: 'spin',
          axis: 'z',
          note: 'impeller',
        },
      ],
    };
  },
};

export const DRIVE_KINDS: EquipmentKind[] = [motor, pump, fan];
