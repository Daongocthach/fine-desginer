import { useCallback, useMemo, useRef, useState } from 'react'
import { actionPartKey, actionsForEvent } from '../utils/event-actions.utils'
import { nearestPartIn } from '../utils/model-3d.utils'
import type { Model3DPick, Model3DSettings, WidgetAction } from '../types'

/** Tooltip under the pointer, in the widget's own (unscaled) pixels. */
export interface Model3DHover {
  x: number
  y: number
  text?: string
  clickable: boolean
}

interface Options {
  runtime: boolean | undefined
  actions: readonly WidgetAction[] | undefined
  parts: Model3DSettings['parts']
  onPartClick?: (partKey: string) => void
}

/**
 * Runtime clicks and hovering on a MODEL_3D model: a click runs the
 * PART_CLICK chain of the clicked part or its nearest ancestor that has one,
 * and the pointer shows that part's tooltip (or its ancestor's) and a hand
 * cursor over clickable parts.
 */
export function useModel3DPartInteraction({ runtime, actions, parts, onPartClick }: Options) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [hover, setHover] = useState<Model3DHover | null>(null)
  const clickable = useMemo(
    () =>
      new Set(
        runtime && onPartClick
          ? actionsForEvent(actions, 'PART_CLICK')
              .map(actionPartKey)
              .filter((key): key is string => Boolean(key))
          : [],
      ),
    [actions, onPartClick, runtime],
  )
  const hasTooltips = Object.values(parts).some((style) => style.tooltip)

  const onPick = useCallback(
    (pick: Model3DPick | null) => {
      const key = pick && nearestPartIn(pick.key, (candidate) => clickable.has(candidate))
      if (key) onPartClick?.(key)
    },
    [clickable, onPartClick],
  )

  const onHover = useCallback(
    (pick: Model3DPick | null, clientX: number, clientY: number) => {
      const tipKey = pick && nearestPartIn(pick.key, (candidate) => Boolean(parts[candidate]?.tooltip))
      const clickKey = pick && nearestPartIn(pick.key, (candidate) => clickable.has(candidate))
      const element = containerRef.current
      if ((!tipKey && !clickKey) || !element) {
        setHover(null)
        return
      }
      // The runtime canvas may be scaled: client pixels back to the widget's own.
      const rect = element.getBoundingClientRect()
      const scale = rect.width ? element.offsetWidth / rect.width : 1
      setHover({
        x: (clientX - rect.left) * scale,
        y: (clientY - rect.top) * scale,
        text: tipKey ? parts[tipKey].tooltip : undefined,
        clickable: Boolean(clickKey),
      })
    },
    [clickable, parts],
  )

  const active = Boolean(runtime && (clickable.size || hasTooltips))
  return {
    containerRef,
    hover: active ? hover : null,
    onPick: runtime && clickable.size ? onPick : undefined,
    onHover: active ? onHover : undefined,
  }
}
