import type { WidgetConfig } from '@/features/widgets/types'

/** Preserve boolean/number types used by runtime comparisons. */
export function parseBindingSample(text: string): string | number | boolean {
  const trimmed = text.trim()
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  const number = Number(trimmed)
  return trimmed !== '' && Number.isFinite(number) ? number : text
}

/** Only the chosen task's keys change; formulas and number conversion stay intact. */
export function colorRulePreset(preset: 'boolean' | 'threshold' | 'states'): WidgetConfig {
  if (preset === 'boolean') return { rules: [{ op: '==', value: true, result: '#22c55e' }], defaultResult: '#ef4444' }
  if (preset === 'threshold')
    return {
      rules: [
        { op: '>=', value: 95, result: '#ef4444' },
        { op: '>=', value: 80, result: '#f59e0b' },
      ],
      defaultResult: '#22c55e',
    }
  return {
    rules: [
      { op: '==', value: 0, result: '#64748b' },
      { op: '==', value: 1, result: '#22c55e' },
      { op: '==', value: 2, result: '#ef4444' },
    ],
    defaultResult: '#f59e0b',
  }
}

export function rangeConversion(
  inputFrom: number,
  inputTo: number,
  outputFrom: number,
  outputTo: number,
): WidgetConfig | null {
  if (![inputFrom, inputTo, outputFrom, outputTo].every(Number.isFinite) || inputFrom === inputTo) return null
  const scale = (outputTo - outputFrom) / (inputTo - inputFrom)
  const offset = outputFrom - inputFrom * scale
  return Number.isFinite(scale) && Number.isFinite(offset) ? { scale, offset } : null
}
