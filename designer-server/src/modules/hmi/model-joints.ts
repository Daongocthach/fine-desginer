import type { PartTriangles } from './model-geometry';
import { coveredArc, roundFaces, type RoundFace } from './model-round-faces';

type Vec = [number, number, number];

/** A part to joint, with its triangles in model coordinates. */
export interface JointPart {
  key: string;
  triangles: PartTriangles;
}

/** Joint found between two parts: `part` turns around `axis` through `pivot` and hangs from `parent`. */
export interface DetectedJoint {
  part: string;
  parent: string;
  /** Point of the axis at the middle of the shared round faces (model coordinates). */
  pivot: Vec;
  /** Unit axis direction (model coordinates). */
  axis: Vec;
  /** Radius of the larger shared round face. */
  radius: number;
  /** Area both parts' coaxial round faces share; larger is surer. */
  score: number;
}

export interface JointDetection {
  /** Root of each jointed group (the base of a robot). */
  bases: string[];
  joints: DetectedJoint[];
  /** Parts no joint was found for (no round face shared with another part, e.g. hidden by a cover). */
  unlinked: string[];
}

/** Machined seats are true cylinders: a draft of 0.5° or more is a casting. */
const MAX_TAPER = Math.sin((0.5 * Math.PI) / 180) ** 2;
/** Most vertices of a part checked against the other part's round faces. */
const MAX_POINTS = 20_000;
/** A face whose end the other part rings over at least this angle (radians) is jointed to it. */
const CONTACT_ARC = Math.PI;

/** Coaxial: axes within this angle (degrees) ... */
const COAXIAL_DEGREES = 1.5;
/** ... and lines closer than this share of the smaller radius (or of the model size). */
const COAXIAL_OFFSET = 0.05;

interface PartFaces {
  key: string;
  faces: RoundFace[];
  /** Bounding box volume: the largest end of a chain is its base. */
  volume: number;
  /** Sample of the part's vertices. */
  points: Vec[];
}

interface Edge {
  a: string;
  b: string;
  score: number;
  axis: Vec;
  pivot: Vec;
  radius: number;
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const addScaled = (a: Vec, b: Vec, s: number): Vec => [
  a[0] + b[0] * s,
  a[1] + b[1] * s,
  a[2] + b[2] * s,
];

function boxOf(triangles: PartTriangles) {
  const min: Vec = [Infinity, Infinity, Infinity];
  const max: Vec = [-Infinity, -Infinity, -Infinity];
  const { positions } = triangles;
  for (let i = 0; i < positions.length; i += 3)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], positions[i + k]);
      max[k] = Math.max(max[k], positions[i + k]);
    }
  return { min, max };
}

/** Distance between the axis lines of two faces (assumed parallel). */
function lineOffset(a: RoundFace, b: RoundFace): number {
  const offset = sub(b.center, a.center);
  const across = addScaled(offset, a.axis, -dot(offset, a.axis));
  return Math.hypot(...across);
}

/**
 * Best joint between two parts: a pair of coaxial round faces, one on each,
 * that meet along the axis (a shaft in its bore, two flanges face to face).
 * Scored by the smaller side's round area on that axis, so bolts and screw
 * holes lose to bearings and housings.
 */
function twoSided(a: PartFaces, b: PartFaces, size: number): Edge | undefined {
  const cos = Math.cos((COAXIAL_DEGREES * Math.PI) / 180);
  let best: Edge | undefined;
  for (const fa of a.faces)
    for (const fb of b.faces) {
      const alignment = dot(fa.axis, fb.axis);
      if (Math.abs(alignment) < cos) continue;
      if (
        lineOffset(fa, fb) >
        Math.max(COAXIAL_OFFSET * Math.min(fa.radius, fb.radius), size * 1e-4)
      )
        continue;
      // Extents along fa's axis: the faces must touch or overlap (gap below the larger radius).
      const base = fa.center;
      const along = (face: RoundFace, end: number) =>
        dot(sub(addScaled(face.center, face.axis, end), base), fa.axis);
      const [la, ha] = fa.range;
      const lb = Math.min(along(fb, fb.range[0]), along(fb, fb.range[1]));
      const hb = Math.max(along(fb, fb.range[0]), along(fb, fb.range[1]));
      const gap = Math.max(la, lb) - Math.min(ha, hb);
      if (gap > Math.max(fa.radius, fb.radius)) continue;
      const score = Math.min(
        coaxialArea(a.faces, fa),
        coaxialArea(b.faces, fa),
      );
      if (best && score <= best.score) continue;
      const middle = (Math.max(la, lb) + Math.min(ha, hb)) / 2;
      const axis = fa.area >= fb.area ? fa.axis : fb.axis;
      best = {
        a: a.key,
        b: b.key,
        score,
        axis,
        pivot: addScaled(fa.center, fa.axis, middle),
        radius: Math.max(fa.radius, fb.radius),
      };
    }
  return best;
}

/**
 * One-sided joint: a round face of `a` whose end `b` rings around (a bearing
 * seat whose mate inside `b` is not modelled, a flange `b` is bolted over).
 */
function oneSided(a: PartFaces, b: PartFaces, size: number): Edge | undefined {
  let best: Edge | undefined;
  for (const face of a.faces) {
    const tolerance = Math.max(face.radius * 0.1, size * 0.002);
    for (const end of face.range) {
      const ring = b.points.filter((point) => {
        const offset = sub(point, face.center);
        const along = dot(offset, face.axis);
        if (Math.abs(along - end) > tolerance) return false;
        return (
          Math.hypot(...addScaled(offset, face.axis, -along)) <=
          face.radius * 1.15
        );
      });
      if (ring.length < 6) continue;
      const arc = coveredArc(ring, face.axis, face.center);
      if (arc < CONTACT_ARC) continue;
      const score = coaxialArea(a.faces, face) * (arc / (2 * Math.PI));
      if (best && score <= best.score) continue;
      best = {
        a: a.key,
        b: b.key,
        score,
        axis: face.axis,
        pivot: addScaled(face.center, face.axis, end),
        radius: face.radius,
      };
    }
  }
  return best;
}

/** Strongest one-sided joint between two parts, either way round. */
function oneSidedBetween(
  a: PartFaces,
  b: PartFaces,
  size: number,
): Edge | undefined {
  const edges = [oneSided(a, b, size), oneSided(b, a, size)].filter(
    (edge): edge is Edge => Boolean(edge),
  );
  return edges.sort((x, y) => y.score - x.score)[0];
}

function samplePoints({ positions }: PartTriangles): Vec[] {
  const count = positions.length / 3;
  const step = Math.max(1, Math.ceil(count / MAX_POINTS));
  const points: Vec[] = [];
  for (let i = 0; i < count; i += step)
    points.push([positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]]);
  return points;
}

/** Round area of a part on the axis line of `face`. */
function coaxialArea(faces: RoundFace[], face: RoundFace): number {
  const cos = Math.cos((COAXIAL_DEGREES * Math.PI) / 180);
  let area = 0;
  for (const other of faces)
    if (
      Math.abs(dot(other.axis, face.axis)) >= cos &&
      lineOffset(face, other) <=
        COAXIAL_OFFSET * Math.max(face.radius, other.radius)
    )
      area += other.area;
  return area;
}

/** Parts joined by joints, one list per group (parts without a joint are in none). */
function groupsOf(parts: JointPart[], tree: Map<string, Edge[]>): string[][] {
  const groups: string[][] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    if (seen.has(part.key) || !tree.has(part.key)) continue;
    const members: string[] = [];
    const stack = [part.key];
    seen.add(part.key);
    while (stack.length) {
      const key = stack.pop()!;
      members.push(key);
      for (const edge of tree.get(key) ?? []) {
        const other = edge.a === key ? edge.b : edge.a;
        if (seen.has(other)) continue;
        seen.add(other);
        stack.push(other);
      }
    }
    groups.push(members);
  }
  return groups;
}

/** Joints of a group, each part hanging from its neighbour nearer to `root`. */
function jointsFrom(root: string, tree: Map<string, Edge[]>): DetectedJoint[] {
  const joints: DetectedJoint[] = [];
  const done = new Set([root]);
  const queue = [root];
  while (queue.length) {
    const key = queue.shift()!;
    for (const edge of tree.get(key) ?? []) {
      const child = edge.a === key ? edge.b : edge.a;
      if (done.has(child)) continue;
      done.add(child);
      queue.push(child);
      joints.push({
        part: child,
        parent: key,
        pivot: roundVec(edge.pivot),
        axis: roundVec(signed(edge.axis)),
        radius: round(edge.radius),
        score: round(edge.score),
      });
    }
  }
  return joints;
}

/** Distance between two boxes (0 when they overlap). */
function boxGap(a: { min: Vec; max: Vec }, b: { min: Vec; max: Vec }): number {
  return Math.hypot(
    ...[0, 1, 2].map((k) =>
      Math.max(0, a.min[k] - b.max[k], b.min[k] - a.max[k]),
    ),
  );
}

/** Stable sign: the largest component points the positive way. */
function signed(axis: Vec): Vec {
  const largest = axis.reduce(
    (best, value, index) =>
      Math.abs(value) > Math.abs(axis[best]) ? index : best,
    0,
  );
  return axis[largest] < 0 ? [-axis[0], -axis[1], -axis[2]] : axis;
}

const round = (value: number) =>
  value === 0 ? 0 : Number(value.toPrecision(6));
const roundVec = (value: Vec): Vec => [
  round(value[0]),
  round(value[1]),
  round(value[2]),
];

/**
 * Joints of a set of parts (the links of a robot, a gearbox and its shafts):
 * every pair of parts sharing coaxial round faces is a candidate joint, and
 * the strongest candidates that join all parts without a loop (maximum
 * spanning tree) are the joints. Each group hangs from `base` when it is in
 * the group, otherwise from its largest end part.
 */
export function detectJoints(
  parts: JointPart[],
  base?: string,
): JointDetection {
  const boxes = parts.map((part) => boxOf(part.triangles));
  const size = Math.max(
    1e-9,
    ...boxes
      .map(({ min, max }) =>
        Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]),
      )
      .filter(Number.isFinite),
  );
  const faces: PartFaces[] = parts.map((part, index) => {
    const { min, max } = boxes[index];
    const volume = Number.isFinite(min[0])
      ? (max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2])
      : 0;
    // Tiny holes (screws, pins) and drafted castings (cones) are no joints.
    const kept = roundFaces(part.triangles).filter(
      (face) => face.radius >= size * 0.002 && face.taper <= MAX_TAPER,
    );
    return {
      key: part.key,
      faces: kept,
      volume,
      points: samplePoints(part.triangles),
    };
  });
  // Kruskal, strongest first: two-sided joints, then one-sided ones join what is left.
  const group = new Map(parts.map((part) => [part.key, part.key]));
  const find = (key: string): string => {
    let root = key;
    while (group.get(root) !== root) root = group.get(root)!;
    return root;
  };
  const tree = new Map<string, Edge[]>();
  for (const between of [twoSided, oneSidedBetween]) {
    const edges: Edge[] = [];
    for (let i = 0; i < faces.length; i++)
      for (let j = i + 1; j < faces.length; j++) {
        if (find(faces[i].key) === find(faces[j].key)) continue;
        const edge = between(faces[i], faces[j], size);
        if (edge) edges.push(edge);
      }
    for (const edge of edges.sort((x, y) => y.score - x.score)) {
      const [ra, rb] = [find(edge.a), find(edge.b)];
      if (ra === rb) continue;
      group.set(ra, rb);
      for (const key of [edge.a, edge.b])
        tree.set(key, [...(tree.get(key) ?? []), edge]);
    }
  }
  const volumes = new Map(faces.map((part) => [part.key, part.volume]));
  const boxOfKey = new Map(
    parts.map((part, index) => [part.key, boxes[index]]),
  );
  const groups = groupsOf(parts, tree);
  // The main group holds the base (or is the largest); the others hang from the part nearest to it.
  const main =
    groups.find((members) => base !== undefined && members.includes(base)) ??
    [...groups].sort((x, y) => y.length - x.length)[0] ??
    [];
  const joints: DetectedJoint[] = [];
  const bases: string[] = [];
  for (const members of groups) {
    let root: string;
    if (members === main) {
      const ends = members.filter((key) => (tree.get(key)?.length ?? 0) <= 1);
      root =
        base && members.includes(base)
          ? base
          : (ends.length ? ends : members).reduce((best, key) =>
              (volumes.get(key) ?? 0) > (volumes.get(best) ?? 0) ? key : best,
            );
    } else {
      const gapTo = (key: string) =>
        Math.min(
          ...main.map((other) =>
            boxGap(boxOfKey.get(key)!, boxOfKey.get(other)!),
          ),
        );
      root = members.reduce((best, key) =>
        gapTo(key) < gapTo(best) ? key : best,
      );
    }
    bases.push(root);
    joints.push(...jointsFrom(root, tree));
  }
  return {
    bases,
    joints,
    unlinked: parts.map((part) => part.key).filter((key) => !tree.has(key)),
  };
}
