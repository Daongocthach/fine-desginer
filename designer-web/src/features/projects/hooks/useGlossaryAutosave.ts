import { useEffect, useRef, useState } from 'react'
import type { ProjectGlossaryTerm } from '../types'
import { usePutProjectGlossary } from './useProjectLocalization'

/** Serialize full-glossary writes; edits made during a request remain pending. */
export function useGlossaryAutosave(
  projectId: string,
  terms: ProjectGlossaryTerm[],
  initial: string,
  enabled: boolean,
) {
  const { mutateAsync } = usePutProjectGlossary(projectId)
  const [saved, setSaved] = useState(initial)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<{ snapshot: string; error: unknown } | null>(null)
  const [commit, setCommit] = useState(0)
  const inFlight = useRef(false)
  const immediate = useRef(false)
  const snapshot = JSON.stringify(terms)
  const dirty = snapshot !== saved

  useEffect(() => {
    if (!enabled || !dirty || saving || inFlight.current || failure?.snapshot === snapshot) return
    const timer = window.setTimeout(
      () => {
        immediate.current = false
        inFlight.current = true
        setSaving(true)
        setFailure(null)
        void mutateAsync(JSON.parse(snapshot) as ProjectGlossaryTerm[])
          .then(() => setSaved(snapshot))
          .catch((error: unknown) => setFailure({ snapshot, error }))
          .finally(() => {
            inFlight.current = false
            setSaving(false)
          })
      },
      immediate.current ? 0 : 600,
    )
    return () => window.clearTimeout(timer)
  }, [commit, dirty, enabled, failure, mutateAsync, saving, snapshot])

  return {
    dirty: dirty || saving,
    saving,
    error: failure?.snapshot === snapshot ? failure.error : null,
    flush: () => {
      immediate.current = true
      setCommit((value) => value + 1)
    },
    retry: () => {
      immediate.current = true
      setFailure(null)
      setCommit((value) => value + 1)
    },
  }
}
