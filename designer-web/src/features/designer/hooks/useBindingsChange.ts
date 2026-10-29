import type { WidgetBinding, WidgetPatch } from '@/features/widgets/types'

export function useBindingsChange(onChange: (patch: WidgetPatch) => void) {
  return (bindings: WidgetBinding[]) => onChange({ bindings })
}
