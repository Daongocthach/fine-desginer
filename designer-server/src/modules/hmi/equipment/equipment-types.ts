import type { Mesh, Vec3 } from './mesh';

/**
 * Node of a generated model: a named part placed at `at` in its parent's
 * frame (never turned, so a part's x/y/z are the model's), drawing `mesh`
 * in its own frame. Children follow their parent when it moves.
 */
export interface EquipmentNode {
  /** Unique in the model, ASCII without spaces (the viewer keeps it as is). */
  name: string;
  at?: Vec3;
  mesh?: Mesh;
  /** `#rrggbb` (sRGB). */
  color?: string;
  metal?: number;
  rough?: number;
  children?: EquipmentNode[];
}

export type MotionKind = 'spin' | 'angle' | 'move';

/** How a part moves: around/along an axis through its node origin. */
export interface EquipmentMotion {
  part: string;
  motion: MotionKind;
  axis: 'x' | 'y' | 'z';
  /** Degrees for angle; metres of travel for move. */
  limits?: [number, number];
  /** One line on what the motion is (shown to the agent). */
  note: string;
}

export interface EquipmentBuild {
  root: EquipmentNode;
  motions: EquipmentMotion[];
}

export type ParamSpec =
  | {
      key: string;
      type: 'number';
      def: number;
      min: number;
      max: number;
      help: string;
    }
  | { key: string; type: 'enum'; def: string; values: string[]; help: string }
  | { key: string; type: 'boolean'; def: boolean; help: string }
  | { key: string; type: 'color'; def: string; help: string };

export type Params = Record<string, number | string | boolean>;

export interface EquipmentKind {
  kind: string;
  /** Short description for the agent: what it is and its parts. */
  summary: string;
  params: ParamSpec[];
  build(params: Params): EquipmentBuild;
}

/** Readers of validated params. */
export const num = (params: Params, key: string) => params[key] as number;
export const str = (params: Params, key: string) => params[key] as string;
export const flag = (params: Params, key: string) => params[key] as boolean;

/** Shared finishes. */
export const STEEL = { color: '#9ca3af', metal: 0.7, rough: 0.35 };
export const DARK = { color: '#374151', metal: 0.4, rough: 0.6 };
export const MOTOR_BLUE = { color: '#2563eb', metal: 0.3, rough: 0.5 };
export const SAFETY_YELLOW = { color: '#facc15', metal: 0.1, rough: 0.6 };

export function part(
  name: string,
  mesh: Mesh | undefined,
  finish: { color?: string; metal?: number; rough?: number } = {},
  at?: Vec3,
  children?: EquipmentNode[],
): EquipmentNode {
  return { name, mesh, at, children, ...finish };
}

export function colorParam(
  def: string,
  help = 'Main colour #rrggbb',
): ParamSpec {
  return { key: 'color', type: 'color', def, help };
}
