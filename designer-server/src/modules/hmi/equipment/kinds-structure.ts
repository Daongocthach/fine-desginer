import {
  colorParam,
  flag,
  num,
  part,
  str,
  type EquipmentKind,
  type EquipmentNode,
} from './equipment-types';
import { box, merge, xf, type Mesh } from './mesh';

const RAIL_HEIGHT = 1.1;
const POST = 0.045;
/** Cap on grating bars per direction. */
const MAX_BARS = 80;

/** Grating: a frame and bars both ways, top at y = 0. */
function grating(width: number, depth: number): Mesh {
  const t = 0.04;
  const bars: Mesh[] = [
    xf(box(width, t, 0.05), { at: [0, -t / 2, depth / 2 - 0.025] }),
    xf(box(width, t, 0.05), { at: [0, -t / 2, -depth / 2 + 0.025] }),
    xf(box(0.05, t, depth), { at: [width / 2 - 0.025, -t / 2, 0] }),
    xf(box(0.05, t, depth), { at: [-width / 2 + 0.025, -t / 2, 0] }),
  ];
  const along = Math.min(MAX_BARS, Math.floor(depth / 0.06));
  for (let k = 1; k < along; k++)
    bars.push(
      xf(box(width, t * 0.8, 0.008), {
        at: [0, -t * 0.4, -depth / 2 + (k * depth) / along],
      }),
    );
  const across = Math.min(MAX_BARS, Math.floor(width / 0.2));
  for (let k = 1; k < across; k++)
    bars.push(
      xf(box(0.006, t * 0.3, depth), {
        at: [-width / 2 + (k * width) / across, -t * 0.15, 0],
      }),
    );
  return merge(...bars);
}

/** Handrail on one side from a to b (x/z at deck level y = 0). */
function rail(a: [number, number], b: [number, number]): Mesh {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const posts = Math.max(1, Math.ceil(length / 1.5));
  const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
  const mid: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const bar = (y: number, thick: number) =>
    xf(alongX ? box(length, thick, thick) : box(thick, thick, length), {
      at: [mid[0], y, mid[1]],
    });
  const out: Mesh[] = [
    bar(RAIL_HEIGHT, POST),
    bar(RAIL_HEIGHT / 2, POST * 0.7),
    // Toe board.
    xf(alongX ? box(length, 0.1, 0.01) : box(0.01, 0.1, length), {
      at: [mid[0], 0.05, mid[1]],
    }),
  ];
  for (let k = 0; k <= posts; k++) {
    const f = k / posts;
    out.push(
      xf(box(POST, RAIL_HEIGHT, POST), {
        at: [
          a[0] + (b[0] - a[0]) * f,
          RAIL_HEIGHT / 2,
          a[1] + (b[1] - a[1]) * f,
        ],
      }),
    );
  }
  return merge(...out);
}

const platform: EquipmentKind = {
  kind: 'platform',
  category: 'structure',
  summary:
    'Steel access platform: grated deck on legs with handrails on the back and sides (front +Z open for stairs/ladder unless frontRail). Parts: Deck, Legs, Handrail',
  params: [
    {
      key: 'width',
      type: 'number',
      def: 3,
      min: 0.5,
      max: 30,
      help: 'Width (x) m',
    },
    {
      key: 'depth',
      type: 'number',
      def: 1.5,
      min: 0.5,
      max: 30,
      help: 'Depth (z) m',
    },
    {
      key: 'height',
      type: 'number',
      def: 2,
      min: 0.2,
      max: 20,
      help: 'Deck height m',
    },
    {
      key: 'frontRail',
      type: 'boolean',
      def: false,
      help: 'Handrail on the front too',
    },
    colorParam('#f59e0b', 'Steel colour'),
  ],
  build(p) {
    const [w, d, h] = [num(p, 'width'), num(p, 'depth'), num(p, 'height')];
    const [x, z] = [w / 2 - POST / 2, d / 2 - POST / 2];
    const finish = { color: str(p, 'color'), metal: 0.4, rough: 0.55 };
    const legs: Mesh[] = [];
    const bays = Math.max(1, Math.ceil(w / 3));
    for (let k = 0; k <= bays; k++)
      for (const side of [-1, 1])
        legs.push(
          xf(box(0.08, h - 0.04, 0.08), {
            at: [
              -w / 2 + 0.04 + (k * (w - 0.08)) / bays,
              (h - 0.04) / 2,
              side * (d / 2 - 0.04),
            ],
          }),
        );
    const rails = [
      rail([-x, -z], [x, -z]),
      rail([-x, -z], [-x, z]),
      rail([x, -z], [x, z]),
    ];
    if (flag(p, 'frontRail')) rails.push(rail([-x, z], [x, z]));
    const children: EquipmentNode[] = [
      part('Deck', grating(w, d), finish, [0, h, 0]),
      part('Legs', merge(...legs), finish),
      part('Handrail', merge(...rails), finish, [0, h, 0]),
    ];
    return {
      root: part('Platform', undefined, {}, undefined, children),
      motions: [],
    };
  },
};

export const STRUCTURE_KINDS: EquipmentKind[] = [platform];
