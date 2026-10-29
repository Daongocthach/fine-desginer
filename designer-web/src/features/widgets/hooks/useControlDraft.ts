import { useRef, useState } from 'react'

/** Draft value of a control being edited; the ref mirrors it for handlers running before a re-render. */
export function useControlDraft<T>() {
  const [draft, setDraftState] = useState<T | null>(null)
  const draftRef = useRef<T | null>(null)
  const setDraft = (next: T | null) => {
    draftRef.current = next
    setDraftState(next)
  }
  return { draft, draftRef, setDraft }
}
