/** Placement math of `layout_model_scene`: view axes (Y up), metres, degrees. */

export type Vec3 = [number, number, number];
/** 3×3 rotation, row-major. */
type Mat3 = number[];

export type UpAxis = 'X' | 'Y' | 'Z';

export interface Box {
  min: Vec3;
  max: Vec3;
}

/** Turns the file's up axis onto Y, like the viewer's `modelOrientation`. */
const UP_CORRECTION: Record<UpAxis, Mat3> = {
  X: [0, -1, 0, 1, 0, 0, 0, 0, 1],
  Y: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  Z: [1, 0, 0, 0, 0, 1, 0, -1, 0],
};

const DEGREES = 180 / Math.PI;

function rotationY(degrees: number): Mat3 {
  const angle = degrees / DEGREES;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

function multiply(a: Mat3, b: Mat3): Mat3 {
  const out: number[] = [];
  for (let row = 0; row < 3; row++)
    for (let column = 0; column < 3; column++)
      out.push(
        a[row * 3] * b[column] +
          a[row * 3 + 1] * b[3 + column] +
          a[row * 3 + 2] * b[6 + column],
      );
  return out;
}

function apply(m: Mat3, [x, y, z]: Vec3): Vec3 {
  return [
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
  ];
}

/** Euler angles in three.js' default XYZ order, in degrees. */
function eulerXYZ(m: Mat3): Vec3 {
  const y = Math.asin(Math.min(Math.max(m[2], -1), 1));
  const [x, z] =
    Math.abs(m[2]) < 0.9999999
      ? [Math.atan2(-m[5], m[8]), Math.atan2(-m[1], m[0])]
      : [Math.atan2(m[7], m[4]), 0];
  return [x, y, z].map((value) => round(value * DEGREES)) as Vec3;
}

/** Rounded, without a negative zero. */
export function round(value: number, digits = 4) {
  return Number(value.toFixed(digits)) + 0;
}

/** The model's box once its up axis is turned onto Y. */
export function uprightBox(box: Box, up: UpAxis): Box {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const x of [box.min[0], box.max[0]])
    for (const y of [box.min[1], box.max[1]])
      for (const z of [box.min[2], box.max[2]]) {
        const point = apply(UP_CORRECTION[up], [x, y, z]);
        for (let axis = 0; axis < 3; axis++) {
          min[axis] = Math.min(min[axis], point[axis]);
          max[axis] = Math.max(max[axis], point[axis]);
        }
      }
  return { min, max };
}

export function boxSize(box: Box): Vec3 {
  return [0, 1, 2].map((axis) => box.max[axis] - box.min[axis]) as Vec3;
}

/**
 * Position and rotation of a model object so that the centre of its upright
 * base stands at (x, 0, z), turned `yaw` degrees around Y.
 */
export function placeModel(
  box: Box,
  up: UpAxis,
  scale: number,
  at: { x: number; z: number; yaw: number },
): { position: Vec3; rotation: Vec3 } {
  const upright = uprightBox(box, up);
  const base: Vec3 = [
    ((upright.min[0] + upright.max[0]) / 2) * scale,
    upright.min[1] * scale,
    ((upright.min[2] + upright.max[2]) / 2) * scale,
  ];
  const turn = rotationY(at.yaw);
  const offset = apply(turn, base);
  return {
    position: [at.x - offset[0], -offset[1], at.z - offset[2]].map((value) =>
      round(value),
    ) as Vec3,
    rotation: eulerXYZ(multiply(turn, UP_CORRECTION[up])),
  };
}

/** Floor-plan rectangle (x, z) of a footprint centred at (x, z) and turned `yaw` degrees. */
export function footprintBounds(
  x: number,
  z: number,
  width: number,
  depth: number,
  yaw: number,
) {
  const angle = yaw / DEGREES;
  const [c, s] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  const halfX = (width * c + depth * s) / 2;
  const halfZ = (width * s + depth * c) / 2;
  return { minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ };
}
