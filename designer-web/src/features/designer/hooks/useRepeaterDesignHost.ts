import { useMemo } from 'react'
import type { RepeaterHostValue } from '@/features/widgets/hooks/useRepeaterHost'
import type { DesignerWidget } from '@/features/widgets/types'
import { repeaterOwnerIds, repeaterTemplates } from '@/features/widgets/utils/repeater.utils'

const NO_WIDGETS: DesignerWidget[] = []

/**
 * Repeater host of the design canvas: templates only. The template children
 * stay ordinary canvas widgets (selectable, editable); a REPEATER draws faded
 * copies of them for its preview items.
 */
export function useRepeaterDesignHost(widgets: readonly DesignerWidget[]): RepeaterHostValue {
  return useMemo(() => {
    const templates = repeaterTemplates(widgets, repeaterOwnerIds(widgets))
    return { templateOf: (id: string) => templates.get(id) ?? NO_WIDGETS }
  }, [widgets])
}
