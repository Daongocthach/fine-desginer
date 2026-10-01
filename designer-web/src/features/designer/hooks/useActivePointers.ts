import { useEffect, useRef, type RefObject } from 'react'

/**
 * Pointers currently down anywhere on the page (drag, resize, pinch, slider…).
 * Work that re-renders the editor, such as a save round-trip, can wait for the
 * set to empty instead of landing in the middle of a gesture.
 */
export function useActivePointers(): RefObject<ReadonlySet<number>> {
  const pointersRef = useRef<Set<number>>(new Set())

  useEffect(() => {
    const pointers = pointersRef.current
    const add = (event: PointerEvent) => {
      // A new primary pointer means no earlier pointer of its kind is still down,
      // which also drops any id whose pointerup was never delivered.
      if (event.isPrimary) pointers.clear()
      pointers.add(event.pointerId)
    }
    const remove = (event: PointerEvent) => pointers.delete(event.pointerId)
    const clear = () => pointers.clear()
    // Capture phase, so handlers that stop propagation cannot hide the events.
    window.addEventListener('pointerdown', add, true)
    window.addEventListener('pointerup', remove, true)
    window.addEventListener('pointercancel', remove, true)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('pointerdown', add, true)
      window.removeEventListener('pointerup', remove, true)
      window.removeEventListener('pointercancel', remove, true)
      window.removeEventListener('blur', clear)
      pointers.clear()
    }
  }, [])

  return pointersRef
}
