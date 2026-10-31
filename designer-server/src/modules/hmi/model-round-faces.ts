import type { PartTriangles } from './model-geometry';

/**
 * Round faces (shafts, bores, flanges, housings) of a triangle mesh, found as
 * the designer's "axis from round face" pick finds one: smooth faces are
 * grown over edges where the normal turns gently, and a cylinder is fitted to
 * each (axis = the direction every normal is perpendicular to, centre = the
 * circle the facets lie on). Same fit as designer-web
 * `model-3d/model-3d-cylinder-fit.ts`; keep both in sync.
 */

type Vec = [number, number, number];

export interface RoundFace {
  /** Unit axis direction. */
  axis: Vec;
  /** A point of the axis. */
  center: Vec;
  radius: number;
  /** Area of the facets on the cylinder. */
  area: number;
  /** Extent of the facets along the axis, measured from `center`. */
  range: [number, number];
  /** Angle (radians) the face covers around the axis. */
  arc: number;
  /** Mean squared normal component along the axis: 0 for a true cylinder, sin²(draft) for a cone. */
  taper: number;
}

const SMOOTH_COS = Math.cos((20 * Math.PI) / 180);
const MIN_SPREAD = 0.01;
const MIN_ARC = (12 * Math.PI) / 180;
const MIN_FACETS = 8;
const REFINE_STEPS = 3;

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec) => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vec): Vec => scale(a, 1 / (length(a) || 1));

interface Facet {
  centroid: Vec;
  normal: Vec;
  area: number;
  corners: [Vec, Vec, Vec];
}

/** Facets and edge neighbours of a mesh; vertices are welded by position (CAD faces often split them). */
function meshOf(triangles: PartTriangles) {
  const { positions, indices } = triangles;
  const count = Math.floor(indices.length / 3);
  let min = Infinity;
  let max = -Infinity;
  for (const value of positions) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const quantum = Math.max((max - min) * 1e-6, 1e-9);
  const welded = new Map<string, number>();
  const ids = new Int32Array(positions.length / 3);
  for (let vertex = 0; vertex < ids.length; vertex++) {
    const key = `${Math.round(positions[vertex * 3] / quantum)},${Math.round(positions[vertex * 3 + 1] / quantum)},${Math.round(positions[vertex * 3 + 2] / quantum)}`;
    let id = welded.get(key);
    if (id === undefined) welded.set(key, (id = welded.size));
    ids[vertex] = id;
  }
  const vertex = (index: number): Vec => [
    positions[index * 3],
    positions[index * 3 + 1],
    positions[index * 3 + 2],
  ];
  const facets: Facet[] = [];
  const edges = new Map<string, number[]>();
  for (let triangle = 0; triangle < count; triangle++) {
    const [a, b, c] = [0, 1, 2].map((corner) =>
      vertex(indices[triangle * 3 + corner]),
    );
    const normal = cross(sub(b, a), sub(c, a));
    const area = length(normal) / 2;
    facets.push({
      centroid: scale(add(add(a, b), c), 1 / 3),
      normal: area > 0 ? normalize(normal) : normal,
      area,
      corners: [a, b, c],
    });
    for (let corner = 0; corner < 3; corner++) {
      const p = ids[indices[triangle * 3 + corner]];
      const q = ids[indices[triangle * 3 + ((corner + 1) % 3)]];
      if (p === q) continue;
      const key = p < q ? `${p},${q}` : `${q},${p}`;
      const list = edges.get(key);
      if (list) list.push(triangle);
      else edges.set(key, [triangle]);
    }
  }
  const neighbours: number[][] = Array.from({ length: count }, () => []);
  for (const list of edges.values())
    for (const triangle of list)
      for (const other of list)
        if (other !== triangle) neighbours[triangle].push(other);
  return { facets, neighbours };
}

/** Eigenvector of the smallest eigenvalue of a symmetric 3×3 matrix (Jacobi), with the eigenvalues ascending. */
export function smallestEigenvector(matrix: number[][]): {
  vector: Vec;
  values: Vec;
} {
  const a = matrix.map((row) => [...row]);
  const v = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let sweep = 0; sweep < 32; sweep++) {
    if (a[0][1] ** 2 + a[0][2] ** 2 + a[1][2] ** 2 < 1e-20) break;
    for (const [p, q] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ]) {
      if (Math.abs(a[p][q]) < 1e-30) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t =
        Math.sign(theta || 1) /
        (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1);
      const s = t * c;
      for (let k = 0; k < 3; k++) {
        const [akp, akq] = [a[k][p], a[k][q]];
        a[k][p] = c * akp - s * akq;
        a[k][q] = s * akp + c * akq;
      }
      for (let k = 0; k < 3; k++) {
        const [apk, aqk] = [a[p][k], a[q][k]];
        a[p][k] = c * apk - s * aqk;
        a[q][k] = s * apk + c * aqk;
      }
      for (let k = 0; k < 3; k++) {
        const [vkp, vkq] = [v[k][p], v[k][q]];
        v[k][p] = c * vkp - s * vkq;
        v[k][q] = s * vkp + c * vkq;
      }
    }
  }
  const order = [0, 1, 2].sort((x, y) => a[x][x] - a[y][y]);
  return {
    vector: normalize([v[0][order[0]], v[1][order[0]], v[2][order[0]]]),
    values: order.map((i) => a[i][i]) as Vec,
  };
}

function solve3(m: number[][], b: number[]): Vec | undefined {
  const det = (x: number[][]) =>
    x[0][0] * (x[1][1] * x[2][2] - x[1][2] * x[2][1]) -
    x[0][1] * (x[1][0] * x[2][2] - x[1][2] * x[2][0]) +
    x[0][2] * (x[1][0] * x[2][1] - x[1][1] * x[2][0]);
  const d = det(m);
  if (Math.abs(d) < 1e-30) return undefined;
  return [0, 1, 2].map(
    (column) =>
      det(
        m.map((row, i) => row.map((value, j) => (j === column ? b[i] : value))),
      ) / d,
  ) as Vec;
}

interface Fit {
  axis: Vec;
  center: Vec;
  radius: number;
  spread: number;
  taper: number;
}

function fitFacets(facets: Facet[]): Fit | undefined {
  const m = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  let total = 0;
  for (const { normal, area } of facets) {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++) m[i][j] += area * normal[i] * normal[j];
    total += area;
  }
  if (total <= 0) return undefined;
  const { vector: axis, values } = smallestEigenvector(m);
  const seed: Vec = Math.abs(axis[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = normalize(sub(seed, scale(axis, dot(seed, axis))));
  const v = cross(axis, u);
  const normal = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const rhs = [0, 0, 0];
  for (const { centroid, area } of facets) {
    const x = dot(centroid, u);
    const y = dot(centroid, v);
    const row = [x, y, 1];
    const z = -(x * x + y * y);
    for (let i = 0; i < 3; i++) {
      rhs[i] += area * row[i] * z;
      for (let j = 0; j < 3; j++) normal[i][j] += area * row[i] * row[j];
    }
  }
  const solution = solve3(normal, rhs);
  if (!solution) return undefined;
  const [cx, cy] = [-solution[0] / 2, -solution[1] / 2];
  const radiusSq = cx * cx + cy * cy - solution[2];
  if (!(radiusSq > 0)) return undefined;
  return {
    axis,
    center: add(scale(u, cx), scale(v, cy)),
    radius: Math.sqrt(radiusSq),
    spread: values[1] / total,
    taper: values[0] / total,
  };
}

function offsetOf(point: Vec, fit: Fit): Vec {
  const offset = sub(point, fit.center);
  return sub(offset, scale(fit.axis, dot(offset, fit.axis)));
}

function inliers(facets: Facet[], fit: Fit): Facet[] {
  const tolerance = fit.radius * 0.08;
  return facets.filter(({ centroid, normal }) => {
    const offset = offsetOf(centroid, fit);
    const distance = length(offset);
    if (distance < 1e-12) return false;
    return (
      Math.abs(distance - fit.radius) <= tolerance &&
      Math.abs(dot(normal, fit.axis)) < 0.3 &&
      Math.abs(dot(normal, scale(offset, 1 / distance))) > 0.85
    );
  });
}

function arcOf(facets: Facet[], fit: Fit): number {
  return coveredArc(
    facets.map(({ centroid }) => centroid),
    fit.axis,
    fit.center,
  );
}

/** Angle (radians) points cover around an axis: the full turn minus the largest gap between them. */
export function coveredArc(points: Vec[], axis: Vec, center: Vec): number {
  const offsets = points
    .map((point) => {
      const offset = sub(point, center);
      return sub(offset, scale(axis, dot(offset, axis)));
    })
    .filter((offset) => length(offset) > 1e-12);
  if (offsets.length < 2) return 0;
  const u = normalize(offsets[0]);
  const v = cross(axis, u);
  const angles = offsets
    .map((offset) => Math.atan2(dot(offset, v), dot(offset, u)))
    .sort((a, b) => a - b);
  let gap = angles[0] + 2 * Math.PI - angles[angles.length - 1];
  for (let i = 1; i < angles.length; i++)
    gap = Math.max(gap, angles[i] - angles[i - 1]);
  return 2 * Math.PI - gap;
}

/** Cylinder of a group of facets, or `undefined` when they are flat or not on one cylinder. */
function roundFaceOf(facets: Facet[]): RoundFace | undefined {
  let current = facets;
  let fit = fitFacets(current);
  for (let step = 0; fit && step < REFINE_STEPS; step++) {
    const kept = inliers(current, fit);
    if (kept.length < 4) return undefined;
    if (kept.length === current.length) break;
    current = kept;
    fit = fitFacets(current);
  }
  const arc = fit ? arcOf(current, fit) : 0;
  if (!fit || fit.spread < MIN_SPREAD || arc < MIN_ARC) return undefined;
  let low = Infinity;
  let high = -Infinity;
  let area = 0;
  // Extent from the corners: CAD tessellations run long triangles along the axis.
  for (const facet of current) {
    for (const corner of facet.corners) {
      const along = dot(sub(corner, fit.center), fit.axis);
      low = Math.min(low, along);
      high = Math.max(high, along);
    }
    area += facet.area;
  }
  return {
    axis: fit.axis,
    center: fit.center,
    radius: fit.radius,
    area,
    range: [low, high],
    arc,
    taper: fit.taper,
  };
}

/** Every round face of a mesh: one per smooth face that lies on a cylinder. */
export function roundFaces(triangles: PartTriangles): RoundFace[] {
  const { facets, neighbours } = meshOf(triangles);
  const visited = new Uint8Array(facets.length);
  const faces: RoundFace[] = [];
  for (let seed = 0; seed < facets.length; seed++) {
    if (visited[seed] || facets[seed].area <= 0) continue;
    visited[seed] = 1;
    const region = [facets[seed]];
    const queue = [seed];
    for (let head = 0; head < queue.length; head++) {
      const triangle = queue[head];
      for (const next of neighbours[triangle]) {
        if (visited[next] || facets[next].area <= 0) continue;
        if (dot(facets[next].normal, facets[triangle].normal) < SMOOTH_COS)
          continue;
        visited[next] = 1;
        region.push(facets[next]);
        queue.push(next);
      }
    }
    if (region.length < MIN_FACETS) continue;
    const face = roundFaceOf(region);
    if (face) faces.push(face);
  }
  return faces;
}
