import {
  colorParam,
  flag,
  num,
  part,
  str,
  type EquipmentKind,
  type EquipmentNode,
} from './equipment-types';
import { cylinderX, emptyMesh, merge, tube, xf, type Mesh } from './mesh';

const RAD = Math.PI / 180;

const diameterParam = {
  key: 'diameter',
  type: 'number',
  def: 0.1,
  min: 0.01,
  max: 2,
  help: 'Pipe outer diameter m',
} as const;

const PIPE_COLOR = '#94a3b8';

const finishOf = (color: string) => ({ color, metal: 0.6, rough: 0.35 });

/** Open pipe with a wall along X from x = 0 to `length`. */
function pipeX(radius: number, length: number): Mesh {
  return xf(tube(radius, radius * 0.85, length, 24), { rotate: [0, 0, -90] });
}

/** Open pipe with a wall along Z from z = 0 to `length`. */
function pipeZ(radius: number, length: number): Mesh {
  return xf(tube(radius, radius * 0.85, length, 24), { rotate: [90, 0, 0] });
}

/** Flange disc across X starting at `x`, `thick` long toward `sign`. */
function flangeX(radius: number, x: number, sign: number): Mesh {
  const thick = radius * 0.35;
  return xf(cylinderX(radius * 1.6, thick, 24), {
    at: [sign > 0 ? x - thick : x, 0, 0],
  });
}

/**
 * Bent tube of centreline radius `bend` in the XZ plane around the origin,
 * from angle 0 (point [bend, 0, 0]) to `degrees` (towards +Z).
 */
function bentTube(bend: number, radius: number, degrees: number): Mesh {
  const mesh = emptyMesh();
  const segments = Math.max(6, Math.round(degrees / 5));
  const sides = 20;
  for (let k = 0; k <= segments; k++) {
    const angle = (k / segments) * degrees * RAD;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    for (let j = 0; j <= sides; j++) {
      const around = (j / sides) * Math.PI * 2;
      const [nr, ny] = [Math.cos(around), Math.sin(around)];
      mesh.p.push(
        (bend + radius * nr) * cos,
        radius * ny,
        (bend + radius * nr) * sin,
      );
      mesh.n.push(nr * cos, ny, nr * sin);
    }
  }
  for (let k = 0; k < segments; k++)
    for (let j = 0; j < sides; j++) {
      const a = k * (sides + 1) + j;
      const b = a + sides + 1;
      mesh.i.push(a, a + 1, b, b, a + 1, b + 1);
    }
  return mesh;
}

const pipe: EquipmentKind = {
  kind: 'pipe',
  category: 'piping',
  summary:
    'Straight pipe along X lying on the floor. Parts: Run, Flanges? Ports a (-X end), b (+X end)',
  params: [
    {
      key: 'length',
      type: 'number',
      def: 2,
      min: 0.05,
      max: 60,
      help: 'Length m',
    },
    diameterParam,
    { key: 'flanges', type: 'boolean', def: true, help: 'Flanged ends' },
    colorParam(PIPE_COLOR),
  ],
  build(p) {
    const r = num(p, 'diameter') / 2;
    const length = num(p, 'length');
    const half = length / 2;
    const flanges = flag(p, 'flanges');
    const cy = flanges ? r * 1.6 : r;
    const finish = finishOf(str(p, 'color'));
    const children: EquipmentNode[] = [
      part('Run', xf(pipeX(r, length), { at: [-half, 0, 0] }), finish, [
        0,
        cy,
        0,
      ]),
    ];
    if (flanges)
      children.push(
        part(
          'Flanges',
          merge(flangeX(r, -half, -1), flangeX(r, half, 1)),
          finish,
          [0, cy, 0],
        ),
      );
    return {
      root: part('Pipe', undefined, {}, undefined, children),
      motions: [],
      ports: [
        { name: 'a', at: [-half, cy, 0], dir: [-1, 0, 0] },
        { name: 'b', at: [half, cy, 0], dir: [1, 0, 0] },
      ],
    };
  },
};

const elbow: EquipmentKind = {
  kind: 'elbow',
  category: 'piping',
  summary:
    '90° pipe elbow turning in the floor plane, on the floor. Parts: Bend. Ports a (faces -Z), b (faces -X)',
  params: [
    diameterParam,
    {
      key: 'bendRadius',
      type: 'number',
      def: 0.15,
      min: 0.01,
      max: 6,
      help: 'Centreline bend radius m (at least 0.6 × diameter)',
    },
    colorParam(PIPE_COLOR),
  ],
  build(p) {
    const r = num(p, 'diameter') / 2;
    const bend = Math.max(num(p, 'bendRadius'), r * 1.2);
    // Centred on x/z: the bend box runs from c to c + bend + r both ways.
    const c = -(bend + r) / 2;
    return {
      root: part('Elbow', undefined, {}, undefined, [
        part(
          'Bend',
          xf(bentTube(bend, r, 90), { at: [c, 0, c] }),
          finishOf(str(p, 'color')),
          [0, r, 0],
        ),
      ]),
      motions: [],
      ports: [
        { name: 'a', at: [c + bend, r, c], dir: [0, 0, -1] },
        { name: 'b', at: [c, r, c + bend], dir: [-1, 0, 0] },
      ],
    };
  },
};

const tee: EquipmentKind = {
  kind: 'tee',
  category: 'piping',
  summary:
    'Equal pipe tee on the floor: run along X, branch towards +Z. Parts: Run, Branch. Ports a (-X), b (+X), branch (+Z)',
  params: [
    diameterParam,
    {
      key: 'branchLength',
      type: 'number',
      def: 0.15,
      min: 0.01,
      max: 6,
      help: 'Length of each leg from the centre m (at least the diameter)',
    },
    colorParam(PIPE_COLOR),
  ],
  build(p) {
    const r = num(p, 'diameter') / 2;
    const leg = Math.max(num(p, 'branchLength'), r * 2);
    // Centred on z: the run is behind the middle, the branch end in front.
    const runZ = -(leg - r) / 2;
    const finish = finishOf(str(p, 'color'));
    return {
      root: part('Tee', undefined, {}, undefined, [
        part('Run', xf(pipeX(r, leg * 2), { at: [-leg, 0, 0] }), finish, [
          0,
          r,
          runZ,
        ]),
        part('Branch', pipeZ(r * 0.999, leg), finish, [0, r, runZ]),
      ]),
      motions: [],
      ports: [
        { name: 'a', at: [-leg, r, runZ], dir: [-1, 0, 0] },
        { name: 'b', at: [leg, r, runZ], dir: [1, 0, 0] },
        { name: 'branch', at: [0, r, runZ + leg], dir: [0, 0, 1] },
      ],
    };
  },
};

export const PIPING_KINDS: EquipmentKind[] = [pipe, elbow, tee];
