import type { DesignerWidget } from '@/features/widgets/types'
import { remapTagIds } from '@/features/widgets/utils/popup-params.utils'

/**
 * Widgets with every reference to tag `fromId` (bindings, formulas, write
 * targets, scripts, popup parameters, text templates…) replaced by `toId`.
 * Returns the new list and how many widgets changed.
 */
export function replaceTagInWidgets(
  widgets: readonly DesignerWidget[],
  fromId: string,
  toId: string,
): { widgets: DesignerWidget[]; changed: number } {
  if (!fromId || !toId || fromId.toLowerCase() === toId.toLowerCase()) return { widgets: [...widgets], changed: 0 }
  const map = { [fromId.toLowerCase()]: toId.toLowerCase() }
  let changed = 0
  const next = widgets.map((widget) => {
    const remapped = remapTagIds(widget, map)
    if (remapped === widget) return widget
    changed++
    // A binding's embedded tag summary would show the old tag; the panel reads it again by id.
    return {
      ...remapped,
      bindings: remapped.bindings?.map((binding, index) =>
        binding.tagId !== widget.bindings?.[index]?.tagId ? { ...binding, tag: undefined } : binding,
      ),
    }
  })
  return { widgets: next, changed }
}
