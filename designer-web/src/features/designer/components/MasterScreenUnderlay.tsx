import { memo, useMemo } from 'react'
import { WidgetRenderer } from '@/features/widgets/components/WidgetRenderer'
import { useScreenWidgets } from '@/features/widgets/hooks'
import type { TagValueSnapshot } from '@/features/tags/types'
import { descendantIds } from '@/features/widgets/utils/popup-params.utils'
import { masterScreenIdOf } from '@/features/runtime/utils/runtime-stage.utils'

interface MasterScreenUnderlayProps {
  screenId: string
  config?: Record<string, unknown> | null
  projectId?: string
  values?: TagValueSnapshot
}

/**
 * The master (frame) screen's widgets under the design canvas, faded and not
 * selectable, so the screen is designed around its shared header and menu.
 * They are edited on the master screen itself.
 */
export const MasterScreenUnderlay = memo(function MasterScreenUnderlay({
  screenId,
  config,
  projectId,
  values,
}: MasterScreenUnderlayProps) {
  const masterId = masterScreenIdOf(config, screenId)
  const widgetsQuery = useScreenWidgets(masterId)
  const widgets = useMemo(() => {
    const all = widgetsQuery.data ?? []
    // Popups of the master open at runtime only.
    const hidden = new Set<string>()
    for (const widget of all)
      if (widget.type.toUpperCase() === 'POPUP') {
        hidden.add(widget.id)
        for (const id of descendantIds(all, widget.id)) hidden.add(id)
      }
    return all.filter((widget) => !hidden.has(widget.id) && widget.visible !== false)
  }, [widgetsQuery.data])
  if (!masterId || !widgets.length) return null
  return (
    <div
      aria-hidden="true"
      data-master-underlay={masterId}
      className="pointer-events-none absolute inset-0 select-none opacity-60"
      style={{ zIndex: 0 }}
    >
      {widgets.map((widget) => (
        <div
          key={widget.id}
          className="absolute"
          style={{
            left: widget.x,
            top: widget.y,
            width: widget.width,
            height: widget.height,
            transform: `rotate(${widget.rotation}deg)`,
            zIndex: widget.zIndex,
          }}
        >
          <WidgetRenderer widget={widget} projectId={projectId} values={values} />
        </div>
      ))}
    </div>
  )
})
