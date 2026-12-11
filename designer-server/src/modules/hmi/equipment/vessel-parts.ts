import { box, cylinder, cylinderZ, merge, sphere, xf, type Mesh } from './mesh';

/** Legs just outside a vertical shell of radius `r`, from the floor to `top`. */
export function legs(
  count: number,
  r: number,
  top: number,
  size: number,
): Mesh {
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
export function ladder(r: number, y0: number, y1: number): Mesh {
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
export function nozzleZ(
  radius: number,
  length: number,
  at: [number, number, number],
) {
  return merge(
    xf(cylinderZ(radius, length, 20), { at }),
    xf(cylinderZ(radius * 1.6, length * 0.12, 20), {
      at: [at[0], at[1], at[2] + length * 0.88],
    }),
  );
}

/** Vertical nozzle with a flange, up from `at`. */
export function nozzleY(
  radius: number,
  length: number,
  at: [number, number, number],
) {
  return merge(
    xf(cylinder(radius, length, radius, 20), { at }),
    xf(cylinder(radius * 1.6, length * 0.12, radius * 1.6, 20), {
      at: [at[0], at[1] + length * 0.88, at[2]],
    }),
  );
}

/** Ends of a vertical vessel: dished (2:1 ellipsoidal), cone or flat. */
export function heads(head: string, r: number, depth: number) {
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

export const vesselParams = (diameter: number, height: number) =>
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

/**
 * Fill body of a vertical vessel of inner radius `r`: the bottom shape (as
 * `heads` draws it, `depth` deep) and `height` of straight shell above it.
 * Origin at the inner bottom, so scaling y shows the level.
 */
export function liquid(head: string, r: number, depth: number, height: number) {
  return merge(
    xf(heads(head, r, depth).bottom, { at: [0, depth, 0] }),
    xf(cylinder(r, height), { at: [0, depth, 0] }),
  );
}
