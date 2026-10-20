import { useEffect, useRef } from 'react'

const reloadPage = () => window.location.reload()

/** Reload once per mounted view when the server reports that its release changed. */
export function useRuntimeReleaseReload(outdated: boolean, reload = reloadPage) {
  const requested = useRef(false)
  useEffect(() => {
    if (!outdated || requested.current) return
    requested.current = true
    reload()
  }, [outdated, reload])
}
