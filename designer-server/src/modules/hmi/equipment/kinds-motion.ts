import {
  colorParam,
  DARK,
  flag,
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
} from './mesh';

const robotArm: EquipmentKind = {
  kind: 'robot_arm',
  category: 'motion',
  summary:
    'Articulated robot arm, nested so children follow: Base > Turret (angle y) > LowerArm (angle z, shoulder) > UpperArm (angle z, elbow; reaches +X) > Wrist (angle z) > Tool (angle x, gripper)',
  params: [
    {
      key: 'reach',
      type: 'number',
      def: 1.4,
      min: 0.2,
      max: 6,
      help: 'Overall height ≈ reach m',
    },
    colorParam('#f97316'),
  ],
  build(p) {
    const s = num(p, 'reach') / 1.4;
    const body = { color: str(p, 'color'), metal: 0.2, rough: 0.5 };
    const cap = (r: number, w: number) =>
      xf(cylinderZ(r, w, 24), { at: [0, 0, -w / 2] });
    const tool = part(
      'Tool',
      merge(
        cylinderX(0.07 * s, 0.03 * s, 24),
        xf(box(0.04 * s, 0.14 * s, 0.1 * s), { at: [0.05 * s, 0, 0] }),
        xf(box(0.1 * s, 0.025 * s, 0.05 * s), { at: [0.12 * s, 0.05 * s, 0] }),
        xf(box(0.1 * s, 0.025 * s, 0.05 * s), { at: [0.12 * s, -0.05 * s, 0] }),
      ),
      DARK,
      [0.14 * s, 0, 0],
    );
    const wrist = part(
      'Wrist',
      merge(cap(0.07 * s, 0.14 * s), cylinderX(0.055 * s, 0.14 * s)),
      body,
      [0.62 * s, 0, 0],
      [tool],
    );
    const upper = part(
      'UpperArm',
      merge(
        cap(0.11 * s, 0.24 * s),
        xf(box(0.62 * s, 0.13 * s, 0.13 * s), { at: [0.31 * s, 0, 0] }),
      ),
      body,
      [0, 0.7 * s, 0],
      [wrist],
    );
    const lower = part(
      'LowerArm',
      merge(
        cap(0.13 * s, 0.26 * s),
        xf(box(0.16 * s, 0.7 * s, 0.14 * s), { at: [0, 0.35 * s, 0.03 * s] }),
      ),
      body,
      [0, 0.32 * s, 0],
      [upper],
    );
    const turret = part(
      'Turret',
      merge(
        cylinder(0.2 * s, 0.22 * s),
        xf(box(0.24 * s, 0.3 * s, 0.3 * s), { at: [0, 0.28 * s, 0] }),
      ),
      body,
      [0, 0.16 * s, 0],
      [lower],
    );
    const base = part(
      'Base',
      merge(cylinder(0.26 * s, 0.04 * s), cylinder(0.22 * s, 0.16 * s)),
      DARK,
      undefined,
      [turret],
    );
    const motions: EquipmentMotion[] = [
      {
        part: 'Turret',
        motion: 'angle',
        axis: 'y',
        limits: [-170, 170],
        note: 'axis 1, base rotation',
      },
      {
        part: 'LowerArm',
        motion: 'angle',
        axis: 'z',
        limits: [-90, 90],
        note: 'axis 2, shoulder (positive leans back)',
      },
      {
        part: 'UpperArm',
        motion: 'angle',
        axis: 'z',
        limits: [-120, 90],
        note: 'axis 3, elbow (negative lowers the arm)',
      },
      {
        part: 'Wrist',
        motion: 'angle',
        axis: 'z',
        limits: [-120, 120],
        note: 'axis 5, wrist bend',
      },
      {
        part: 'Tool',
        motion: 'angle',
        axis: 'x',
        limits: [-360, 360],
        note: 'axis 6, tool flange',
      },
    ];
    return {
      root: part('Robot', undefined, {}, undefined, [base]),
      motions,
    };
  },
};

const cabinet: EquipmentKind = {
  kind: 'cabinet',
  category: 'electrical',
  summary:
    'Electrical control cabinet, doors on the front (+Z). Parts: Body, Plinth, Door1/Door2 (angle y, opens outwards), on Door1: Lamp1..n (pilot lights for colour/blink), Screen, Handle',
  params: [
    {
      key: 'width',
      type: 'number',
      def: 0.8,
      min: 0.2,
      max: 6,
      help: 'Width m',
    },
    {
      key: 'height',
      type: 'number',
      def: 2,
      min: 0.2,
      max: 3,
      help: 'Height m (with plinth)',
    },
    {
      key: 'depth',
      type: 'number',
      def: 0.5,
      min: 0.1,
      max: 2,
      help: 'Depth m',
    },
    {
      key: 'doors',
      type: 'number',
      def: 1,
      min: 1,
      max: 2,
      help: '1 or 2 doors',
    },
    {
      key: 'lamps',
      type: 'number',
      def: 3,
      min: 0,
      max: 6,
      help: 'Pilot lights on the door',
    },
    {
      key: 'screen',
      type: 'boolean',
      def: true,
      help: 'Operator screen on the door',
    },
    colorParam('#d6d3d1'),
  ],
  build(p) {
    const [w, h, d] = [num(p, 'width'), num(p, 'height'), num(p, 'depth')];
    const plinth = Math.min(0.1, h * 0.08);
    const bodyH = h - plinth;
    const doors = Math.round(num(p, 'doors'));
    const doorW = w / doors - 0.006;
    const finish = { color: str(p, 'color'), metal: 0.2, rough: 0.55 };
    const lampColors = [
      '#ef4444',
      '#facc15',
      '#22c55e',
      '#f8fafc',
      '#3b82f6',
      '#f97316',
    ];
    const doorParts: EquipmentNode[] = [];
    const count = Math.round(num(p, 'lamps'));
    const lampR = Math.min(0.02, doorW / (count * 4 || 1));
    for (let k = 0; k < count; k++)
      doorParts.push(
        part(
          `Lamp${k + 1}`,
          merge(
            cylinderZ(lampR * 1.3, 0.008, 20),
            xf(sphere(lampR, 0, 90, 16), {
              rotate: [90, 0, 0],
              at: [0, 0, 0.008],
            }),
          ),
          { color: lampColors[k], rough: 0.3 },
          [doorW * 0.5 + (k - (count - 1) / 2) * lampR * 4, bodyH * 0.82, 0.02],
        ),
      );
    if (flag(p, 'screen'))
      doorParts.push(
        part(
          'Screen',
          box(Math.min(doorW * 0.6, 0.3), Math.min(doorW * 0.45, 0.22), 0.012),
          { color: '#0f172a', rough: 0.2 },
          [doorW * 0.5, bodyH * 0.62, 0.026],
        ),
      );
    doorParts.push(
      part('Handle', box(0.025, 0.14, 0.03), DARK, [
        doorW - 0.05,
        bodyH * 0.5,
        0.035,
      ]),
    );
    const doorMesh = xf(box(doorW, bodyH - 0.01, 0.02), {
      at: [doorW / 2, bodyH / 2, 0.01],
    });
    const children: EquipmentNode[] = [
      part(
        'Plinth',
        xf(box(w, plinth, d * 0.96), { at: [0, plinth / 2, 0] }),
        DARK,
      ),
      part(
        'Body',
        xf(box(w, bodyH, d - 0.02), { at: [0, plinth + bodyH / 2, -0.01] }),
        finish,
      ),
      part(
        'Door1',
        doorMesh,
        finish,
        [-w / 2, plinth, d / 2 - 0.02],
        doorParts,
      ),
    ];
    const motions: EquipmentMotion[] = [
      {
        part: 'Door1',
        motion: 'angle',
        axis: 'y',
        limits: [-110, 0],
        note: 'hinge on the left; negative opens',
      },
    ];
    if (doors === 2) {
      children.push(
        part(
          'Door2',
          xf(doorMesh, { scale: [-1, 1, 1] }),
          finish,
          [w / 2, plinth, d / 2 - 0.02],
          [
            part('Handle2', box(0.025, 0.14, 0.03), DARK, [
              -doorW + 0.05,
              bodyH * 0.5,
              0.035,
            ]),
          ],
        ),
      );
      motions.push({
        part: 'Door2',
        motion: 'angle',
        axis: 'y',
        limits: [0, 110],
        note: 'hinge on the right; positive opens',
      });
    }
    return {
      root: part('Cabinet', undefined, {}, undefined, children),
      motions,
    };
  },
};

const pneumaticCylinder: EquipmentKind = {
  kind: 'cylinder',
  category: 'motion',
  summary:
    'Pneumatic/hydraulic cylinder on feet, rod out to +X. Parts: Barrel (with end caps and ports), Feet, Rod (moves along x)',
  params: [
    {
      key: 'bore',
      type: 'number',
      def: 0.08,
      min: 0.01,
      max: 0.6,
      help: 'Bore diameter m',
    },
    {
      key: 'stroke',
      type: 'number',
      def: 0.3,
      min: 0.01,
      max: 4,
      help: 'Stroke m',
    },
    colorParam('#94a3b8', 'Barrel colour'),
  ],
  build(p) {
    const bore = num(p, 'bore');
    const stroke = num(p, 'stroke');
    const barrel = stroke + bore * 1.2;
    const cap = bore * 1.5;
    const axisY = cap / 2 + bore * 0.4;
    const x0 = -barrel / 2;
    const capMesh = (x: number) =>
      xf(box(bore * 0.5, cap, cap), { at: [x, 0, 0] });
    const port = (x: number) =>
      xf(cylinder(bore * 0.12, cap / 2 + bore * 0.15, bore * 0.12, 12), {
        at: [x, 0, 0],
      });
    const children = [
      part(
        'Barrel',
        merge(
          xf(cylinderX(bore * 0.6, barrel), { at: [x0, 0, 0] }),
          capMesh(x0),
          capMesh(-x0),
          port(x0 + bore * 0.25),
          port(-x0 - bore * 0.25),
        ),
        { color: str(p, 'color'), metal: 0.6, rough: 0.3 },
        [0, axisY, 0],
      ),
      part(
        'Feet',
        merge(
          xf(box(bore * 0.5, axisY - cap / 2, cap * 1.3), {
            at: [x0, (axisY - cap / 2) / 2, 0],
          }),
          xf(box(bore * 0.5, axisY - cap / 2, cap * 1.3), {
            at: [-x0, (axisY - cap / 2) / 2, 0],
          }),
        ),
        DARK,
      ),
      part(
        'Rod',
        merge(
          xf(cylinderX(bore * 0.25, stroke * 0.95 + bore * 0.5, 20), {
            at: [-stroke * 0.95, 0, 0],
          }),
          xf(tube(bore * 0.4, bore * 0.2, bore * 0.4, 20), {
            rotate: [90, 0, 0],
            at: [bore * 0.7, 0, -bore * 0.2],
          }),
        ),
        { ...STEEL, color: '#e5e7eb' },
        [-x0 + bore * 0.25, axisY, 0],
      ),
    ];
    return {
      root: part('Cylinder', undefined, {}, undefined, children),
      motions: [
        {
          part: 'Rod',
          motion: 'move',
          axis: 'x',
          limits: [0, stroke],
          note: 'rod extends to +X',
        },
      ],
    };
  },
};
export const MOTION_KINDS: EquipmentKind[] = [
  robotArm,
  cabinet,
  pneumaticCylinder,
];
