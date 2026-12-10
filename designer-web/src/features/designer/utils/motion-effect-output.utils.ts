import { applyTransform } from '@/features/widgets/utils/binding-values.utils'
import { isActiveState } from '@/features/widgets/utils/widget-values.utils'
import {
  motionEffectDef,
  motionTransform,
  type MotionEffectKind,
  type MotionEffectSettings,
} from './motion-effects.utils'

export const numericOr = (value: unknown, fallback: number) => {
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) ? number : fallback
}

const trim = (value: number) => String(Number(value.toFixed(2)))

/** Runtime value of the effect for a sample tag value, as the widget renderer would get it. */
export function motionEffectOutput(kind: MotionEffectKind, settings: MotionEffectSettings, sample: number): unknown {
  return applyTransform(sample, { property: kind, transform: motionTransform(kind, settings) })
}

/** One short line: what the widget does for the sample value ("Xoay 45°", "Đang chạy"). */
export function motionEffectResultText(t: (key: string) => string, kind: MotionEffectKind, output: unknown): string {
  const def = motionEffectDef(kind)
  if (def.unit === '')
    return t(isActiveState(output) ? 'designer.binding.motion.resultOn' : 'designer.binding.motion.resultOff')
  const value = numericOr(output, def.rest * def.factor) / def.factor
  return `${trim(value)}${def.unit === '°' ? '°' : ` ${def.unit}`}`
}
