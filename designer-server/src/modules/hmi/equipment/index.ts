import { BadRequestException } from '@nestjs/common';
import type {
  EquipmentKind,
  EquipmentMotion,
  EquipmentNode,
  EquipmentPort,
  Params,
  ParamSpec,
} from './equipment-types';
import { nodeOrigins, writeGlb } from './glb-writer';
import { buildCustom, CUSTOM_SHAPES } from './kinds-custom';
import { CONVEYOR_KINDS } from './kinds-conveyor';
import { DRIVE_KINDS } from './kinds-drives';
import { ELECTRICAL_KINDS } from './kinds-electrical';
import { MOTION_KINDS } from './kinds-motion';
import { PIPING_KINDS } from './kinds-piping';
import { PROCESS_KINDS } from './kinds-process';
import { STRUCTURE_KINDS } from './kinds-structure';
import { VALVE_KINDS } from './kinds-valve';
import type { Vec3 } from './mesh';
import {
  buildSignals,
  readPorts,
  roundVec,
  type GeneratedSignal,
} from './signals';

export type {
  EquipmentCategory,
  EquipmentMotion,
  EquipmentPort,
} from './equipment-types';
export type { GeneratedSignal } from './signals';

/**
 * Parametric equipment models: a kind plus a few sizes become a GLB with
 * named parts and known joints (Y up, metres, standing on y = 0, centred on
 * x/z; fronts face +Z), so they can be simulated and bound right away.
 */
export const EQUIPMENT_KINDS: EquipmentKind[] = [
  ...PROCESS_KINDS,
  ...PIPING_KINDS,
  ...VALVE_KINDS,
  ...DRIVE_KINDS,
  ...CONVEYOR_KINDS,
  ...MOTION_KINDS,
  ...ELECTRICAL_KINDS,
  ...STRUCTURE_KINDS,
];

/** Cap on generated triangles (custom models, huge conveyors). */
const MAX_TRIANGLES = 400_000;

export interface GeneratedMotion extends EquipmentMotion {
  /** Joint origin in model coordinates. */
  pivot: Vec3;
  /** For move: the viewer's travel unit is % of the model's largest side. */
  percentRange?: [number, number];
}

export interface GeneratedEquipment {
  kind: string;
  params: Params;
  glb: Uint8Array;
  /** Bounding box size [x, y, z] in metres. */
  size: Vec3;
  motions: GeneratedMotion[];
  /** Part names in tree order. */
  parts: string[];
  /** What tags can drive: one per motion and per effect (level, light). */
  signals: GeneratedSignal[];
  /** Pipe connection points in model coordinates. */
  ports: EquipmentPort[];
}

function fail(message: string): never {
  throw new BadRequestException(message);
}

export function equipmentKind(kind: string): EquipmentKind | undefined {
  return EQUIPMENT_KINDS.find((item) => item.kind === kind);
}

/** One line per param for help texts: `key=default (min–max|a|b) help`. */
export function describeParams(specs: ParamSpec[]): string {
  return specs
    .map((spec) => {
      if (spec.type === 'number')
        return `${spec.key}=${spec.def} (${spec.min}–${spec.max}) ${spec.help}`;
      if (spec.type === 'enum')
        return `${spec.key}=${spec.def} (${spec.values.join('|')}) ${spec.help}`;
      return `${spec.key}=${spec.def} ${spec.help}`;
    })
    .join('; ');
}

/** Checked params with defaults filled in; unknown keys are an error. */
export function readParams(
  kind: EquipmentKind,
  raw: Record<string, unknown> = {},
): Params {
  const known = new Set(kind.params.map((spec) => spec.key));
  const unknown = Object.keys(raw).filter((key) => !known.has(key));
  if (unknown.length)
    fail(
      `${kind.kind} không có tham số ${unknown.join(', ')}. Có: ${[...known].join(', ')}.`,
    );
  const params: Params = {};
  for (const spec of kind.params) {
    const value = raw[spec.key];
    if (value === undefined || value === null || value === '') {
      params[spec.key] = spec.def;
      continue;
    }
    if (spec.type === 'number') {
      const number = typeof value === 'string' ? Number(value) : value;
      if (
        typeof number !== 'number' ||
        !Number.isFinite(number) ||
        number < spec.min ||
        number > spec.max
      )
        fail(
          `"${spec.key}" phải là số ${spec.min}–${spec.max} (${spec.help}).`,
        );
      params[spec.key] = number;
    } else if (spec.type === 'enum') {
      if (typeof value !== 'string' || !spec.values.includes(value))
        fail(`"${spec.key}" phải là một trong: ${spec.values.join(', ')}.`);
      params[spec.key] = value;
    } else if (spec.type === 'boolean') {
      if (typeof value !== 'boolean') fail(`"${spec.key}" phải là true/false.`);
      params[spec.key] = value;
    } else {
      if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value))
        fail(`"${spec.key}" phải là màu #rrggbb.`);
      params[spec.key] = value.toLowerCase();
    }
  }
  return params;
}

/** World bounds of every mesh of the tree. */
function treeBounds(root: EquipmentNode) {
  const origins = nodeOrigins(root);
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  const walk = (node: EquipmentNode) => {
    const origin = origins.get(node.name)!;
    if (node.mesh) {
      triangles += node.mesh.i.length / 3;
      for (let v = 0; v < node.mesh.p.length; v++) {
        const value = node.mesh.p[v] + origin[v % 3];
        min[v % 3] = Math.min(min[v % 3], value);
        max[v % 3] = Math.max(max[v % 3], value);
      }
    }
    node.children?.forEach(walk);
  };
  walk(root);
  return { min, max, triangles };
}

function names(root: EquipmentNode): string[] {
  return [root.name, ...(root.children ?? []).flatMap(names)];
}

const round = (value: number) => Number(value.toFixed(4)) + 0;

/**
 * Builds a model of `kind` ("custom": from `parts`). Throws BadRequest with a
 * message the agent can act on when the input is wrong.
 */
export function generateEquipment(
  kind: string,
  raw: Record<string, unknown> = {},
  customParts?: unknown,
  name = 'Model',
): GeneratedEquipment {
  let params: Params = {};
  let build;
  if (kind === 'custom') build = buildCustom(customParts, name);
  else {
    const spec = equipmentKind(kind);
    if (!spec)
      fail(
        `Không có loại "${kind}". Có: ${[...EQUIPMENT_KINDS.map((k) => k.kind), 'custom'].join(', ')}.`,
      );
    params = readParams(spec, raw);
    build = spec.build(params);
  }
  const list = names(build.root);
  if (new Set(list).size !== list.length) fail('Tên part bị trùng.');
  const bounds = treeBounds(build.root);
  if (!bounds.triangles) fail('Model không có hình nào.');
  if (bounds.triangles > MAX_TRIANGLES)
    fail(
      `Model quá nặng (${bounds.triangles} tam giác, tối đa ${MAX_TRIANGLES}).`,
    );
  const size = [0, 1, 2].map((axis) =>
    round(bounds.max[axis] - bounds.min[axis]),
  ) as Vec3;
  const largest = Math.max(...size) || 1;
  const origins = nodeOrigins(build.root);
  const origin = (part: string) =>
    origins.get(part) ?? fail(`Chuyển động trỏ tới part không có: ${part}.`);
  const motions = build.motions.map((motion): GeneratedMotion => {
    const pivot = origin(motion.part);
    return {
      ...motion,
      pivot: roundVec(pivot),
      ...(motion.motion === 'move' && motion.limits
        ? {
            percentRange: motion.limits.map((metres) =>
              round((metres / largest) * 100),
            ) as [number, number],
          }
        : {}),
    };
  });
  return {
    kind,
    params,
    glb: writeGlb(build.root, { fineEquipment: { kind, params } }),
    size,
    motions,
    parts: list,
    signals: buildSignals(build.motions, build.effects ?? [], origin),
    ports: readPorts(build.ports ?? []),
  };
}

export { CUSTOM_SHAPES };
