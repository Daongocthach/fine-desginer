import { BadRequestException } from '@nestjs/common';
import type {
  EquipmentBuild,
  EquipmentMotion,
  EquipmentNode,
} from './equipment-types';
import {
  box,
  cylinder,
  sphere,
  torus,
  tube,
  xf,
  type Mesh,
  type Vec3,
} from './mesh';

export const CUSTOM_SHAPES = [
  'box',
  'cylinder',
  'cone',
  'tube',
  'sphere',
  'dome',
  'torus',
] as const;
type Shape = (typeof CUSTOM_SHAPES)[number];

export const MAX_CUSTOM_PARTS = 150;
const NAME = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
const MAX_METRES = 200;

function fail(message: string): never {
  throw new BadRequestException(message);
}

function vector(raw: unknown, label: string, fallback?: Vec3): Vec3 {
  if (raw === undefined || raw === null) {
    if (fallback) return fallback;
    fail(`${label}: thiếu [x,y,z].`);
  }
  if (
    !Array.isArray(raw) ||
    raw.length !== 3 ||
    raw.some(
      (v) =>
        typeof v !== 'number' ||
        !Number.isFinite(v) ||
        Math.abs(v) > MAX_METRES * 10,
    )
  )
    fail(`${label} phải là [x,y,z] số.`);
  return raw as Vec3;
}

/** Sizes in metres, per shape (see the tool help). */
function shapeMesh(shape: Shape, size: number[], label: string): Mesh {
  const need = {
    box: 3,
    cylinder: 2,
    cone: 3,
    tube: 3,
    sphere: 1,
    dome: 2,
    torus: 2,
  }[shape];
  if (
    size.length < need ||
    size
      .slice(0, need)
      .some((v) => typeof v !== 'number' || !(v > 0) || v > MAX_METRES)
  )
    fail(`${label}.size của ${shape} cần ${need} số dương (mét).`);
  const [a, b, c] = size;
  // Shapes are centred on the part origin (+ offset).
  switch (shape) {
    case 'box':
      return box(a, b, c);
    case 'cylinder':
      return xf(cylinder(a / 2, b), { at: [0, -b / 2, 0] });
    case 'cone':
      return xf(cylinder(a / 2, b, c / 2), { at: [0, -b / 2, 0] });
    case 'tube':
      if (c >= a) fail(`${label}: tube cần đường kính trong < ngoài.`);
      return xf(tube(a / 2, c / 2, b), { at: [0, -b / 2, 0] });
    case 'sphere':
      return sphere(a / 2);
    case 'dome':
      return xf(sphere(a / 2, 0, 90), { scale: [1, b / (a / 2), 1] });
    case 'torus':
      return torus(a / 2, b / 2);
  }
}

interface CustomPart {
  name: string;
  parent?: string;
  node: EquipmentNode;
  motion?: EquipmentMotion;
}

function readPart(raw: unknown, index: number): CustomPart {
  const label = `parts[${index}]`;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    fail(`${label} phải là object.`);
  const item = raw as Record<string, unknown>;
  const name = item.name;
  if (typeof name !== 'string' || !NAME.test(name))
    fail(
      `${label}.name phải là chữ/số/_ không dấu, bắt đầu bằng chữ (vd "Arm1").`,
    );
  const shape = item.shape as Shape;
  if (!CUSTOM_SHAPES.includes(shape))
    fail(`${label}.shape phải là một trong: ${CUSTOM_SHAPES.join(', ')}.`);
  const size = Array.isArray(item.size) ? (item.size as number[]) : [];
  const offset = vector(item.offset, `${label}.offset`, [0, 0, 0]);
  const mesh = xf(shapeMesh(shape, size, label), {
    rotate: vector(item.rotate, `${label}.rotate`, [0, 0, 0]),
    at: offset,
  });
  const color = item.color;
  if (
    color !== undefined &&
    (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))
  )
    fail(`${label}.color phải là #rrggbb.`);
  const metal =
    typeof item.metal === 'number'
      ? Math.min(Math.max(item.metal, 0), 1)
      : undefined;
  const parent = item.parent;
  if (parent !== undefined && parent !== null && typeof parent !== 'string')
    fail(`${label}.parent phải là tên part.`);
  const part: CustomPart = {
    name,
    parent: parent ?? undefined,
    node: {
      name,
      at: vector(item.at, `${label}.at`, [0, 0, 0]),
      mesh,
      color,
      metal,
    },
  };
  if (item.motion !== undefined && item.motion !== null) {
    const motion = item.motion;
    if (motion !== 'spin' && motion !== 'angle' && motion !== 'move')
      fail(`${label}.motion phải là spin|angle|move.`);
    const axis = item.axis ?? 'y';
    if (axis !== 'x' && axis !== 'y' && axis !== 'z')
      fail(`${label}.axis phải là x|y|z.`);
    const limits = item.limits;
    if (
      limits !== undefined &&
      (!Array.isArray(limits) ||
        limits.length !== 2 ||
        limits.some((v) => typeof v !== 'number') ||
        limits[0] > limits[1])
    )
      fail(`${label}.limits phải là [min,max].`);
    part.motion = {
      part: name,
      motion,
      axis,
      limits: limits as [number, number] | undefined,
      note:
        typeof item.note === 'string'
          ? item.note.slice(0, 120)
          : `${motion} about ${axis}`,
    };
  }
  return part;
}

/**
 * Model put together from primitive parts. Each part's `at` is its origin
 * (and joint pivot) in its parent's frame; the shape is centred there, moved
 * by `offset` and turned by `rotate` (degrees, about the shape's centre).
 */
export function buildCustom(rawParts: unknown, name: string): EquipmentBuild {
  if (!Array.isArray(rawParts) || !rawParts.length)
    fail('kind "custom" cần "parts": [...].');
  if (rawParts.length > MAX_CUSTOM_PARTS)
    fail(`Tối đa ${MAX_CUSTOM_PARTS} part.`);
  const parts = rawParts.map(readPart);
  const byName = new Map<string, CustomPart>();
  for (const part of parts) {
    if (byName.has(part.name)) fail(`Trùng tên part "${part.name}".`);
    byName.set(part.name, part);
  }
  const roots: EquipmentNode[] = [];
  for (const part of parts) {
    if (!part.parent) {
      roots.push(part.node);
      continue;
    }
    const parent = byName.get(part.parent);
    if (!parent) fail(`Part "${part.name}": không có parent "${part.parent}".`);
    // Walk up to reject cycles.
    for (
      let at: CustomPart | undefined = parent;
      at;
      at = at.parent ? byName.get(at.parent) : undefined
    )
      if (at === part) fail(`Part "${part.name}" nằm trong vòng parent.`);
    (parent.node.children ??= []).push(part.node);
  }
  const root: EquipmentNode = {
    name: NAME.test(name) ? name : 'Model',
    children: roots,
  };
  if (byName.has(root.name)) root.name = `${root.name}_Root`;
  return {
    root,
    motions: parts.flatMap((part) => (part.motion ? [part.motion] : [])),
  };
}
