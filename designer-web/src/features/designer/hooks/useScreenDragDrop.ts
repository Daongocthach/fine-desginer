import { useState, type DragEvent, type HTMLAttributes } from 'react'
import type { ScreenDropTarget } from '../utils/screen-layout.utils'

export type ScreenDragHandlers = Pick<
  HTMLAttributes<HTMLElement>,
  'draggable' | 'onDragStart' | 'onDragEnd' | 'onDragOver' | 'onDragLeave' | 'onDrop'
>

/**
 * Drag-and-drop of screens in the designer's list (native HTML5 drag).
 * `dragProps` makes a screen draggable; `dropProps` makes an element accept a drop at `target`.
 * Both are empty when `enabled` is false (read-only members, or while searching).
 */
export function useScreenDragDrop(
  enabled: boolean,
  onMove: (screenId: string, target: ScreenDropTarget) => void,
) {
  const [dragId, setDragId] = useState<string | null>(null)
  const [overKey, setOverKey] = useState<string | null>(null)

  const dragProps = (screenId: string): ScreenDragHandlers =>
    enabled
      ? {
          draggable: true,
          onDragStart: (event: DragEvent<HTMLElement>) => {
            event.dataTransfer.setData('text/plain', screenId)
            event.dataTransfer.effectAllowed = 'move'
            setDragId(screenId)
          },
          onDragEnd: () => {
            setDragId(null)
            setOverKey(null)
          },
        }
      : {}

  const dropProps = (key: string, target: ScreenDropTarget): ScreenDragHandlers =>
    enabled && dragId
      ? {
          onDragOver: (event: DragEvent<HTMLElement>) => {
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
            if (overKey !== key) setOverKey(key)
          },
          onDragLeave: () => {
            if (overKey === key) setOverKey(null)
          },
          onDrop: (event: DragEvent<HTMLElement>) => {
            event.preventDefault()
            event.stopPropagation()
            const id = dragId
            setDragId(null)
            setOverKey(null)
            if (id && id !== target.beforeScreenId) onMove(id, target)
          },
        }
      : {}

  return { dragId, overKey, dragProps, dropProps }
}
