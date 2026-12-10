import type { BindingRuleOperator } from '@/features/widgets/utils/binding-values.utils'
import type { WidgetBinding, WidgetConfig } from '@/features/widgets/types'
import { bindingTransformOf } from './binding-summary.utils'
import { rangeConversion } from './binding-transform.utils'

/**
 * Motion effects of a widget, as the "Hiệu ứng động" cards edit them. Each
 * effect is one tag binding on a dynamic property (`blink`, `spin`, `rotate`,
 * `moveX`, `moveY`, `scale`, `opacity`); the card's settings are kept in the
 * binding transform as `effect` and turned into the rules / scale+offset the
 * runtime already applies (see applyTransform).
 */

export type MotionEffectKind = 'blink' | 'spin' | 'rotate' | 'moveX' | 'moveY' | 'scale' | 'opacity'

/** when: on/off by a condition · range: tag range → effect range · direct: the tag value as is. */
export type MotionEffectMode = 'when' | 'range' | 'direct'

export type MotionCondition = 'on' | 'off' | 'gt' | 'lt' | 'eq'

export interface MotionEffectSettings {
  mode: MotionEffectMode
  condition: MotionCondition
  /** Threshold of `gt` / `lt` / `eq`. */
  conditionValue: number
  /** Effect value while the condition holds (`when`), in the effect's display unit. */
  onValue: number
  inputFrom: number
  inputTo: number
  outputFrom: number
  outputTo: number
}

export interface MotionEffectDef {
  kind: MotionEffectKind
  /** Modes offered, first is the default. */
  modes: readonly MotionEffectMode[]
  /** Display unit of the effect value ('' for on/off effects). */
  unit: string
  /** Effect value when nothing applies (display unit). */
  rest: number
  defaults: Pick<MotionEffectSettings, 'onValue' | 'outputFrom' | 'outputTo'>
  /** Display unit → runtime value (opacity is shown in % and stored 0..1). */
  factor: number
}

export const MOTION_EFFECTS: readonly MotionEffectDef[] = [
  {
    kind: 'blink',
    modes: ['when'],
    unit: '',
    rest: 0,
    defaults: { onValue: 1, outputFrom: 0, outputTo: 1 },
    factor: 1,
  },
  { kind: 'spin', modes: ['when'], unit: '', rest: 0, defaults: { onValue: 1, outputFrom: 0, outputTo: 1 }, factor: 1 },
  {
    kind: 'rotate',
    modes: ['range', 'when', 'direct'],
    unit: '°',
    rest: 0,
    defaults: { onValue: 90, outputFrom: 0, outputTo: 360 },
    factor: 1,
  },
  {
    kind: 'moveX',
    modes: ['range', 'when', 'direct'],
    unit: 'px',
    rest: 0,
    defaults: { onValue: 50, outputFrom: 0, outputTo: 100 },
    factor: 1,
  },
  {
    kind: 'moveY',
    modes: ['range', 'when', 'direct'],
    unit: 'px',
    rest: 0,
    defaults: { onValue: 50, outputFrom: 0, outputTo: 100 },
    factor: 1,
  },
  {
    kind: 'scale',
    modes: ['when', 'range', 'direct'],
    unit: '%',
    rest: 100,
    defaults: { onValue: 120, outputFrom: 100, outputTo: 200 },
    factor: 0.01,
  },
  {
    kind: 'opacity',
    modes: ['when', 'range', 'direct'],
    unit: '%',
    rest: 100,
    defaults: { onValue: 30, outputFrom: 0, outputTo: 100 },
    factor: 0.01,
  },
]

const DEF_BY_KIND = new Map(MOTION_EFFECTS.map((def) => [def.kind, def]))

export function motionEffectDef(kind: MotionEffectKind): MotionEffectDef {
  return DEF_BY_KIND.get(kind) ?? MOTION_EFFECTS[0]
}

export function isMotionEffectProperty(property: string | undefined): property is MotionEffectKind {
  return property !== undefined && DEF_BY_KIND.has(property as MotionEffectKind)
}

export const MOTION_CONDITIONS: readonly MotionCondition[] = ['on', 'off', 'gt', 'lt', 'eq']

const CONDITION_RULE: Record<MotionCondition, BindingRuleOperator> = {
  on: '!=',
  off: '==',
  gt: '>',
  lt: '<',
  eq: '==',
}

export function conditionNeedsValue(condition: MotionCondition): boolean {
  return condition === 'gt' || condition === 'lt' || condition === 'eq'
}

export function defaultMotionSettings(kind: MotionEffectKind): MotionEffectSettings {
  const def = motionEffectDef(kind)
  return {
    mode: def.modes[0],
    condition: 'on',
    conditionValue: 0,
    onValue: def.defaults.onValue,
    inputFrom: 0,
    inputTo: 100,
    outputFrom: def.defaults.outputFrom,
    outputTo: def.defaults.outputTo,
  }
}

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/** Effect value read from a runtime value (number or bool). */
function toDisplay(def: MotionEffectDef, value: unknown): number | undefined {
  if (typeof value === 'boolean') return value ? 1 : 0
  return finite(value) ? value / def.factor : undefined
}

/** Settings of a binding saved without `effect` (older bindings): read back what the transform does. */
function legacySettings(kind: MotionEffectKind, transform: WidgetConfig): MotionEffectSettings {
  const def = motionEffectDef(kind)
  const settings = defaultMotionSettings(kind)
  const rules = Array.isArray(transform.rules) ? (transform.rules as Array<Record<string, unknown>>) : []
  if (rules.length > 0) {
    const rule = rules[0]
    const value = rule.value
    const numeric = typeof value === 'boolean' ? Number(value) : Number(value)
    let condition: MotionCondition = 'eq'
    if (rule.op === '!=' && numeric === 0) condition = 'on'
    else if (rule.op === '==' && numeric === 1) condition = 'on'
    else if (rule.op === '==' && numeric === 0) condition = 'off'
    else if (rule.op === '>' || rule.op === '>=') condition = 'gt'
    else if (rule.op === '<' || rule.op === '<=') condition = 'lt'
    const onValue = toDisplay(def, rule.result)
    return {
      ...settings,
      mode: def.modes.includes('when') ? 'when' : settings.mode,
      condition,
      conditionValue: Number.isFinite(numeric) ? numeric : 0,
      onValue: onValue ?? settings.onValue,
    }
  }
  if (def.modes.includes('direct') && !finite(transform.scale) && !finite(transform.offset)) {
    return { ...settings, mode: 'direct' }
  }
  if (finite(transform.scale) && transform.scale !== 0) {
    const scale = transform.scale
    const offset = finite(transform.offset) ? transform.offset : 0
    const outputFrom = (settings.inputFrom * scale + offset) / def.factor
    const outputTo = (settings.inputTo * scale + offset) / def.factor
    return { ...settings, mode: 'range', outputFrom, outputTo }
  }
  return settings
}

/** The card settings of an effect binding. */
export function motionSettingsOf(kind: MotionEffectKind, binding: WidgetBinding | undefined): MotionEffectSettings {
  if (!binding) return defaultMotionSettings(kind)
  const transform = bindingTransformOf(binding)
  const saved = transform.effect
  if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
    const def = motionEffectDef(kind)
    const merged = { ...defaultMotionSettings(kind), ...(saved as Partial<MotionEffectSettings>) }
    if (!def.modes.includes(merged.mode)) merged.mode = def.modes[0]
    if (!MOTION_CONDITIONS.includes(merged.condition)) merged.condition = 'on'
    return merged
  }
  return legacySettings(kind, transform)
}

const round = (value: number) => Number(value.toFixed(6))

/** Binding transform that makes the runtime do what `settings` say. */
export function motionTransform(kind: MotionEffectKind, settings: MotionEffectSettings): WidgetConfig {
  const def = motionEffectDef(kind)
  const effect = { ...settings }
  if (settings.mode === 'direct') return { effect }
  if (settings.mode === 'when') {
    const boolean = def.unit === ''
    const value = settings.condition === 'on' || settings.condition === 'off' ? 0 : settings.conditionValue
    return {
      effect,
      rules: [
        {
          op: CONDITION_RULE[settings.condition],
          value,
          result: boolean ? true : round(settings.onValue * def.factor),
        },
      ],
      defaultResult: boolean ? false : round(def.rest * def.factor),
    }
  }
  const outFrom = settings.outputFrom * def.factor
  const outTo = settings.outputTo * def.factor
  const conversion = rangeConversion(settings.inputFrom, settings.inputTo, outFrom, outTo)
  if (!conversion) return { effect }
  return {
    effect,
    scale: round(conversion.scale as number),
    offset: round(conversion.offset as number),
    min: round(Math.min(outFrom, outTo)),
    max: round(Math.max(outFrom, outTo)),
  }
}

/** Kinds in the order the "+ Thêm hiệu ứng" menu lists them. */
export const MOTION_EFFECT_KINDS: readonly MotionEffectKind[] = MOTION_EFFECTS.map((def) => def.kind)

/** Widget config keys of the speed of blinking / spinning. */
export const BLINK_SPEEDS = { slow: 1600, normal: 1000, fast: 500 } as const
export const SPIN_SPEEDS = { slow: 4000, normal: 2000, fast: 800 } as const
export type MotionSpeed = keyof typeof BLINK_SPEEDS

export function speedOf(periods: Record<MotionSpeed, number>, period: unknown): MotionSpeed {
  if (!finite(period)) return 'normal'
  const entries = Object.entries(periods) as Array<[MotionSpeed, number]>
  return entries.reduce((best, entry) => (Math.abs(entry[1] - period) < Math.abs(best[1] - period) ? entry : best))[0]
}
