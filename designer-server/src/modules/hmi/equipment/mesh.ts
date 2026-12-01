/**
 * Triangle meshes of the equipment generator: Y up, metres, counter-clockwise
 * faces seen from outside, one normal per vertex. Shapes are built around
 * their own origin and placed with `xf`.
 */

export type Vec3 = [number, number, number];

export interface Mesh {
  /** x,y,z per vertex. */
  p: number[];
  /** Unit normal per vertex. */
  n: number[];
  /** Three vertex indices per triangle. */
  i: number[];
}

const RAD = Math.PI / 180;

export function emptyMesh(): Mesh {
  return { p: [], n: [], i: [] };
}

export function merge(...meshes: Mesh[]): Mesh {
  const out = emptyMesh();
  for (const mesh of meshes) {
    const offset = out.p.length / 3;
    out.p.push(...mesh.p);
    out.n.push(...mesh.n);
    for (const index of mesh.i) out.i.push(index + offset);
  }
  return out;
}

/** Box of size w×h×d centred on the origin. */
export function box(w: number, h: number, d: number): Mesh {
  const mesh = emptyMesh();
  const [x, y, z] = [w / 2, h / 2, d / 2];
  // normal, then four corners counter-clockwise seen along -normal
  const faces: [Vec3, Vec3[]][] = [
    [
      [1, 0, 0],
      [
        [x, -y, z],
        [x, -y, -z],
        [x, y, -z],
        [x, y, z],
      ],
    ],
    [
      [-1, 0, 0],
      [
        [-x, -y, -z],
        [-x, -y, z],
        [-x, y, z],
        [-x, y, -z],
      ],
    ],
    [
      [0, 1, 0],
      [
        [-x, y, z],
        [x, y, z],
        [x, y, -z],
        [-x, y, -z],
      ],
    ],
    [
      [0, -1, 0],
      [
        [-x, -y, -z],
        [x, -y, -z],
        [x, -y, z],
        [-x, -y, z],
      ],
    ],
    [
      [0, 0, 1],
      [
        [-x, -y, z],
        [x, -y, z],
        [x, y, z],
        [-x, y, z],
      ],
    ],
    [
      [0, 0, -1],
      [
        [x, -y, -z],
        [-x, -y, -z],
        [-x, y, -z],
        [x, y, -z],
      ],
    ],
  ];
  for (const [normal, corners] of faces) {
    const start = mesh.p.length / 3;
    for (const corner of corners) {
      mesh.p.push(...corner);
      mesh.n.push(...normal);
    }
    mesh.i.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  return mesh;
}

/**
 * Surface of revolution around Y of a profile of [radius, y] points. Each
 * profile segment is flat across (sharp edges between segments) and smooth
 * around; a profile walked bottom → outside → top faces outwards.
 */
export function lathe(profile: [number, number][], segments = 32): Mesh {
  const mesh = emptyMesh();
  for (let s = 0; s + 1 < profile.length; s++) {
    const [ra, ya] = profile[s];
    const [rb, yb] = profile[s + 1];
    const [dr, dy] = [rb - ra, yb - ya];
    const length = Math.hypot(dr, dy);
    if (!length) continue;
    const [nr, ny] = [dy / length, -dr / length];
    const start = mesh.p.length / 3;
    for (let k = 0; k <= segments; k++) {
      const angle = (k / segments) * Math.PI * 2;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      mesh.p.push(ra * sin, ya, ra * cos, rb * sin, yb, rb * cos);
      mesh.n.push(nr * sin, ny, nr * cos, nr * sin, ny, nr * cos);
    }
    for (let k = 0; k < segments; k++) {
      const [a0, b0, a1, b1] = [
        start + k * 2,
        start + k * 2 + 1,
        start + k * 2 + 2,
        start + k * 2 + 3,
      ];
      mesh.i.push(a0, a1, b0, a1, b1, b0);
    }
  }
  return mesh;
}

/** Closed cylinder (or cone/frustum) along Y, base at y = 0. */
export function cylinder(
  radius: number,
  height: number,
  topRadius = radius,
  segments = 32,
): Mesh {
  return lathe(
    [
      [0, 0],
      [radius, 0],
      [topRadius, height],
      [0, height],
    ],
    segments,
  );
}

/** Pipe or ring along Y with a wall: outer and inner radius, base at y = 0. */
export function tube(
  outer: number,
  inner: number,
  height: number,
  segments = 32,
): Mesh {
  return lathe(
    [
      [inner, 0],
      [outer, 0],
      [outer, height],
      [inner, height],
      [inner, 0],
    ],
    segments,
  );
}

/**
 * Sphere zone around the origin from polar angle `from` to `to` (degrees,
 * 0 = top pole): 0–90 is the upper half, 90–180 the lower one.
 */
export function sphere(
  radius: number,
  from = 0,
  to = 180,
  segments = 32,
): Mesh {
  const mesh = emptyMesh();
  const rings = Math.max(4, Math.round(((to - from) / 180) * (segments / 2)));
  for (let r = 0; r <= rings; r++) {
    const polar = (from + ((to - from) * r) / rings) * RAD;
    for (let k = 0; k <= segments; k++) {
      const angle = (k / segments) * Math.PI * 2;
      const normal: Vec3 = [
        Math.sin(polar) * Math.sin(angle),
        Math.cos(polar),
        Math.sin(polar) * Math.cos(angle),
      ];
      mesh.p.push(...normal.map((value) => value * radius));
      mesh.n.push(...normal);
    }
  }
  for (let r = 0; r < rings; r++)
    for (let k = 0; k < segments; k++) {
      const a = r * (segments + 1) + k;
      const b = a + segments + 1;
      mesh.i.push(a, b, a + 1, b, b + 1, a + 1);
    }
  return mesh;
}

/** Torus around Y (in the XZ plane), centred on the origin. */
export function torus(
  radius: number,
  tube: number,
  segments = 32,
  sides = 12,
): Mesh {
  const mesh = emptyMesh();
  for (let k = 0; k <= segments; k++) {
    const angle = (k / segments) * Math.PI * 2;
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
    for (let j = 0; j <= sides; j++) {
      const around = (j / sides) * Math.PI * 2;
      const [nr, ny] = [Math.cos(around), Math.sin(around)];
      const r = radius + tube * nr;
      mesh.p.push(r * sin, tube * ny, r * cos);
      mesh.n.push(nr * sin, ny, nr * cos);
    }
  }
  for (let k = 0; k < segments; k++)
    for (let j = 0; j < sides; j++) {
      const a = k * (sides + 1) + j;
      const b = a + sides + 1;
      mesh.i.push(a, b, a + 1, b, b + 1, a + 1);
    }
  return mesh;
}

function rotation([x, y, z]: Vec3): number[] {
  const [cx, sx] = [Math.cos(x * RAD), Math.sin(x * RAD)];
  const [cy, sy] = [Math.cos(y * RAD), Math.sin(y * RAD)];
  const [cz, sz] = [Math.cos(z * RAD), Math.sin(z * RAD)];
  // R = Rx · Ry · Rz (three.js 'XYZ' Euler order), row-major
  return [
    cy * cz,
    -cy * sz,
    sy,
    cx * sz + sx * sy * cz,
    cx * cz - sx * sy * sz,
    -sx * cy,
    sx * sz - cx * sy * cz,
    sx * cz + cx * sy * sz,
    cx * cy,
  ];
}

/** Scaled, then turned (degrees, XYZ order), then moved: a new mesh. */
export function xf(
  mesh: Mesh,
  options: { at?: Vec3; rotate?: Vec3; scale?: Vec3 },
): Mesh {
  const [sx, sy, sz] = options.scale ?? [1, 1, 1];
  const m = rotation(options.rotate ?? [0, 0, 0]);
  const [tx, ty, tz] = options.at ?? [0, 0, 0];
  const p: number[] = [];
  const n: number[] = [];
  for (let v = 0; v < mesh.p.length; v += 3) {
    const [x, y, z] = [mesh.p[v] * sx, mesh.p[v + 1] * sy, mesh.p[v + 2] * sz];
    p.push(
      m[0] * x + m[1] * y + m[2] * z + tx,
      m[3] * x + m[4] * y + m[5] * z + ty,
      m[6] * x + m[7] * y + m[8] * z + tz,
    );
    // Normals take the inverse scale, then the turn.
    const [a, b, c] = [mesh.n[v] / sx, mesh.n[v + 1] / sy, mesh.n[v + 2] / sz];
    const [nx, ny, nz] = [
      m[0] * a + m[1] * b + m[2] * c,
      m[3] * a + m[4] * b + m[5] * c,
      m[6] * a + m[7] * b + m[8] * c,
    ];
    const length = Math.hypot(nx, ny, nz) || 1;
    n.push(nx / length, ny / length, nz / length);
  }
  // A mirroring scale turns faces inside out: flip the winding back.
  const mirrored = sx * sy * sz < 0;
  const i = mirrored
    ? mesh.i.map((_, k) => mesh.i[k - (k % 3) + [0, 2, 1][k % 3]])
    : [...mesh.i];
  return { p, n, i };
}

/** Cylinder along X from x = 0 to x = length (shafts, pipes, horizontal shells). */
export function cylinderX(radius: number, length: number, segments = 32) {
  return xf(cylinder(radius, length, radius, segments), {
    rotate: [0, 0, -90],
  });
}

/** Cylinder along Z from z = 0 to z = length. */
export function cylinderZ(radius: number, length: number, segments = 32) {
  return xf(cylinder(radius, length, radius, segments), { rotate: [90, 0, 0] });
}
