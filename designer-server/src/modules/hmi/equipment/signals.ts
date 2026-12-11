import type {
  EquipmentEffect,
  EquipmentMotion,
  EquipmentPort,
} from './equipment-types';
import type { Vec3 } from './mesh';

/**
 * Something a tag can drive on a generated model: one per motion and per
 * effect. The scene object binds it as `obj_<objectId>_<key>`.
 */
export interface GeneratedSignal {
  /** `[a-z][a-z0-9]{0,15}`, unique in the model. */
  key: string;
  part: string;
  kind: 'spin' | 'angle' | 'move' | 'level' | 'light';
  axis?: 'x' | 'y' | 'z';
  /** Degrees for angle; metres of travel for move. */
  limits?: [number, number];
  /** Part origin in model coordinates (joint, or bottom of a level body). */
  pivot: Vec3;
  /** Lit colour of a light. */
  color?: string;
  note: string;
}

/** Object properties the viewer already has; a signal must not shadow them. */
const RESERVED = new Set(['color', 'visible', 'blink', 'speed']);
const MAX_KEY = 16;

export const SIGNAL_KEY_RE = /^[a-z][a-z0-9]{0,15}$/;

/** Lowercase key from a part name (or hint), made unique with a number. */
export function signalKey(base: string, used: Set<string>): string {
  const stem =
    base
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '')
      .replace(/^[0-9]+/, '')
      .slice(0, MAX_KEY) || 'part';
  let key = stem;
  for (let n = 2; RESERVED.has(key) || used.has(key); n++)
    key = `${stem.slice(0, MAX_KEY - String(n).length)}${n}`;
  used.add(key);
  return key;
}

const round = (value: number) => Number(value.toFixed(4)) + 0;

export const roundVec = (vec: Vec3) => vec.map(round) as Vec3;

/** Signals of the motions (as built) and effects, pivots from the part origins. */
export function buildSignals(
  motions: EquipmentMotion[],
  effects: EquipmentEffect[],
  origin: (part: string) => Vec3,
): GeneratedSignal[] {
  const used = new Set<string>();
  const signals: GeneratedSignal[] = motions.map((motion) => ({
    key: signalKey(motion.part, used),
    part: motion.part,
    kind: motion.motion,
    axis: motion.axis,
    ...(motion.motion !== 'spin' && motion.limits
      ? { limits: motion.limits }
      : {}),
    pivot: roundVec(origin(motion.part)),
    note: motion.note,
  }));
  for (const effect of effects)
    signals.push({
      key: signalKey(
        effect.key ?? (effect.effect === 'level' ? 'level' : effect.part),
        used,
      ),
      part: effect.part,
      kind: effect.effect,
      pivot: roundVec(origin(effect.part)),
      ...(effect.color ? { color: effect.color } : {}),
      note: effect.note,
    });
  return signals;
}

/** Ports rounded like pivots, with unit directions. */
export function readPorts(ports: EquipmentPort[]): EquipmentPort[] {
  return ports.map((port) => {
    const length = Math.hypot(...port.dir) || 1;
    return {
      name: port.name,
      at: roundVec(port.at),
      dir: roundVec(port.dir.map((value) => value / length) as Vec3),
    };
  });
}
