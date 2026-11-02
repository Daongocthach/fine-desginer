import type { Model3DMockSwing, Model3DPartMock, Model3DPartStyle, Model3DPartValues } from '../types'

/** Fastest sample spin (degrees per second). */
export const MAX_MOCK_SPIN = 3600
/** Shortest and longest swing period (seconds). */
export const MIN_MOCK_PERIOD = 0.2
export const MAX_MOCK_PERIOD = 600
/** Widest swing of the angle (degrees) and of the travel (%). */
const MAX_MOCK_ANGLE = 3600
const MAX_MOCK_MOVE = 1000

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function readSwing(value: unknown, limit: number): Model3DMockSwing | undefined {
  if (!value || typeof value !== 'object') return undefined
  const { min, max, period } = value as Record<string, unknown>
  if (!finite(min) || !finite(max) || !finite(period) || min === max) return undefined
  const clamp = (item: number) => Math.min(Math.max(item, -limit), limit)
  return { min: clamp(min), max: clamp(max), period: Math.min(Math.max(period, MIN_MOCK_PERIOD), MAX_MOCK_PERIOD) }
}

/** Sample motion of a part config, or `undefined` when it has none. */
export function readMock(value: unknown): Model3DPartMock | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const { spin, angle, move, blink } = value as Record<string, unknown>
  const mock: Model3DPartMock = {}
  if (finite(spin) && spin !== 0) mock.spin = Math.min(Math.max(spin, -MAX_MOCK_SPIN), MAX_MOCK_SPIN)
  const angleSwing = readSwing(angle, MAX_MOCK_ANGLE)
  if (angleSwing) mock.angle = angleSwing
  const moveSwing = readSwing(move, MAX_MOCK_MOVE)
  if (moveSwing) mock.move = moveSwing
  if (blink === true) mock.blink = true
  return Object.keys(mock).length ? mock : undefined
}

/** Value of a swing at `time` seconds: eased from `min` to `max` and back once per period. */
export function swingValue(swing: Model3DMockSwing, time: number): number {
  const phase = (2 * Math.PI * time) / swing.period
  return swing.min + ((swing.max - swing.min) * (1 - Math.cos(phase))) / 2
}

/** Whether any part swings (the viewer then redraws every frame). */
export function hasMockSwing(parts: Record<string, Model3DPartStyle>): boolean {
  return Object.values(parts).some((style) => style.mock?.angle || style.mock?.move)
}

/**
 * Part values with the sample motion of `parts` at `time` seconds filled in
 * under the bound ones: a tag bound to the same property wins. Returns `bound`
 * itself when no part has sample motion.
 */
export function withMockValues(
  parts: Record<string, Model3DPartStyle>,
  bound: Record<string, Model3DPartValues>,
  time: number,
): Record<string, Model3DPartValues> {
  let values = bound
  for (const [key, style] of Object.entries(parts)) {
    const mock = style.mock
    if (!mock) continue
    const sample: Model3DPartValues = {}
    if (mock.spin) sample.spin = mock.spin
    if (mock.angle) sample.angle = swingValue(mock.angle, time)
    if (mock.move) sample.move = swingValue(mock.move, time)
    if (mock.blink) sample.blink = true
    if (values === bound) values = { ...bound }
    values[key] = { ...sample, ...definedValues(bound[key]) }
  }
  return values
}

function definedValues(values: Model3DPartValues | undefined): Model3DPartValues {
  if (!values) return {}
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Model3DPartValues
}
