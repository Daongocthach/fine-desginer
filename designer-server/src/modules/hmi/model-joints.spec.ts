import { GlbBuilder, type GltfNode } from './model-conversion';
import { GlbGeometry, type PartTriangles } from './model-geometry';
import { detectJoints } from './model-joints';
import { modelPartTree } from './model-parts';
import { roundFaces } from './model-round-faces';

type Vec = [number, number, number];

const normalize = (v: Vec): Vec => {
  const length = Math.hypot(...v);
  return [v[0] / length, v[1] / length, v[2] / length];
};
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Frame along `axis` through `origin`: maps (x, y, z) with z along the axis. */
function frame(axis: Vec, origin: Vec) {
  const w = normalize(axis);
  const u = normalize(cross(Math.abs(w[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0], w));
  const v = cross(w, u);
  return ([x, y, z]: Vec): Vec =>
    [0, 1, 2].map((k) => origin[k] + u[k] * x + v[k] * y + w[k] * z) as Vec;
}

/** Open tube of `segments` sides from `z0` to `z1` (shared vertices, like a CAD face). */
function tube(
  radius: number,
  z0: number,
  z1: number,
  place = frame([0, 0, 1], [0, 0, 0]),
  segments = 32,
): PartTriangles {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const z of [z0, z1])
    for (let i = 0; i < segments; i++) {
      const angle = (2 * Math.PI * i) / segments;
      positions.push(
        ...place([radius * Math.cos(angle), radius * Math.sin(angle), z]),
      );
    }
  for (let i = 0; i < segments; i++) {
    const [a, b, c, d] = [
      i,
      (i + 1) % segments,
      segments + i,
      segments + ((i + 1) % segments),
    ];
    indices.push(a, b, c, b, d, c);
  }
  return {
    positions: Float64Array.from(positions),
    indices: Uint32Array.from(indices),
  };
}

/** Flat ring (washer) across the axis at `z`. */
function washer(
  inner: number,
  outer: number,
  z: number,
  place = frame([0, 0, 1], [0, 0, 0]),
  segments = 32,
): PartTriangles {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const radius of [inner, outer])
    for (let i = 0; i < segments; i++) {
      const angle = (2 * Math.PI * i) / segments;
      positions.push(
        ...place([radius * Math.cos(angle), radius * Math.sin(angle), z]),
      );
    }
  for (let i = 0; i < segments; i++) {
    const [a, b, c, d] = [
      i,
      (i + 1) % segments,
      segments + i,
      segments + ((i + 1) % segments),
    ];
    indices.push(a, c, b, b, c, d);
  }
  return {
    positions: Float64Array.from(positions),
    indices: Uint32Array.from(indices),
  };
}

/** Closed box from `min` to `max`. */
function box(min: Vec, max: Vec): PartTriangles {
  const positions: number[] = [];
  for (let i = 0; i < 8; i++)
    positions.push(
      i & 1 ? max[0] : min[0],
      i & 2 ? max[1] : min[1],
      i & 4 ? max[2] : min[2],
    );
  const faces = [
    [0, 1, 3, 2],
    [4, 6, 7, 5],
    [0, 4, 5, 1],
    [2, 3, 7, 6],
    [0, 2, 6, 4],
    [1, 5, 7, 3],
  ];
  const indices = faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]);
  return {
    positions: Float64Array.from(positions),
    indices: Uint32Array.from(indices),
  };
}

const angleBetween = (a: Vec, b: Vec) =>
  (Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) *
    180) /
  Math.PI;

describe('roundFaces', () => {
  it('fits a tilted tube and skips flat faces', () => {
    const axis = normalize([1, 1, 0.2]);
    const faces = roundFaces(tube(0.2, 0, 1, frame(axis, [1, 2, 3])));
    expect(faces).toHaveLength(1);
    expect(angleBetween(faces[0].axis, axis)).toBeLessThan(1e-3);
    expect(faces[0].radius).toBeGreaterThan(0.19);
    expect(faces[0].taper).toBeLessThan(1e-9);
    expect(roundFaces(box([0, 0, 0], [1, 1, 1]))).toEqual([]);
  });
});

describe('detectJoints', () => {
  const axis = normalize([0.3, -0.2, 1]);
  const place = frame(axis, [0.5, 0.5, 0.5]);

  it('joints coaxial parts, one-sided ones last, from the base', () => {
    const result = detectJoints(
      [
        // Base housing and the shaft turning in it (two-sided).
        { key: '0', triangles: tube(0.12, 0, 0.3, place) },
        { key: '1', triangles: tube(0.1, 0.25, 0.6, place) },
        // A flange plate over the end of the shaft (one-sided, no round face of its own).
        { key: '2', triangles: washer(0.03, 0.11, 0.6, place) },
        // Unrelated block.
        { key: '3', triangles: box([5, 5, 5], [5.2, 5.2, 5.2]) },
      ],
      '0',
    );
    expect(result.bases).toEqual(['0']);
    expect(result.unlinked).toEqual(['3']);
    expect(result.joints.map((joint) => [joint.parent, joint.part])).toEqual([
      ['0', '1'],
      ['1', '2'],
    ]);
    for (const joint of result.joints)
      expect(angleBetween(joint.axis, axis)).toBeLessThan(0.01);
    // The shaft joint sits on the axis, in the overlap of housing and shaft.
    const pivot = result.joints[0].pivot;
    const centre = place([0, 0, 0.275]);
    expect(
      Math.hypot(...pivot.map((value, k) => value - centre[k])),
    ).toBeLessThan(0.002);
  });

  it('starts from the largest end part without a base', () => {
    const result = detectJoints([
      { key: '0', triangles: tube(0.1, 0.25, 0.6, place) },
      { key: '1', triangles: tube(0.3, 0, 0.3, place) },
    ]);
    expect(result.bases).toEqual(['1']);
    expect(result.joints).toHaveLength(1);
    expect(result.joints[0]).toMatchObject({ part: '0', parent: '1' });
  });
});

describe('GlbGeometry', () => {
  it('reads part triangles in model coordinates under the viewer part keys', () => {
    const glb = new GlbBuilder();
    const shaft = tube(0.1, 0, 1);
    const primitive = (triangles: PartTriangles) => ({
      attributes: {
        POSITION: glb.vec3(Float32Array.from(triangles.positions)),
      },
      indices: glb.indices(triangles.indices),
      material: glb.material(),
    });
    const mesh = glb.mesh('SHAFT', [
      primitive(shaft),
      primitive(box([0, 0, 0], [1, 1, 1])),
    ]);
    // Node transforms: the arm is moved 2 up, the shaft turned a quarter around x.
    const shaftNode = glb.node({
      name: 'SHAFT',
      mesh,
      rotation: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
    } as GltfNode);
    const arm = glb.node({
      name: 'ARM',
      children: [shaftNode],
      translation: [0, 2, 0],
    } as GltfNode);
    const content = Buffer.from(glb.write(undefined, arm));

    const tree = modelPartTree('glb', content, 'm');
    expect(tree[0]).toMatchObject({ key: '0', name: 'ARM' });
    expect(tree[0].children[0]).toMatchObject({ key: '0/0', name: 'SHAFT' });
    const geometry = GlbGeometry.parse(content);
    expect(geometry.hasPart('0/0')).toBe(true);
    const triangles = geometry.triangles('0/0/0');
    expect(triangles.indices.length).toBe(shaft.indices.length);
    // A quarter turn around x takes (x, y, z) to (x, -z, y); the arm then moves it up 2.
    const [x, y, z] = Array.from(shaft.positions.slice(32 * 3, 32 * 3 + 3));
    const moved = Array.from(triangles.positions.slice(32 * 3, 32 * 3 + 3));
    expect(moved[0]).toBeCloseTo(x);
    expect(moved[1]).toBeCloseTo(2 - z);
    expect(moved[2]).toBeCloseTo(y);
    expect(geometry.triangles('0').indices.length).toBe(
      shaft.indices.length + 36,
    );
    expect(roundFaces(geometry.triangles('0'))).toHaveLength(1);
    // Shaft (radius 0.1, z 0..1) and unit box, turned and moved like above.
    const bounds = geometry.bounds()!;
    [-0.1, 1, -0.1].forEach((value, axis) =>
      expect(bounds.min[axis]).toBeCloseTo(value),
    );
    [1, 2, 1].forEach((value, axis) =>
      expect(bounds.max[axis]).toBeCloseTo(value),
    );
  });
});
