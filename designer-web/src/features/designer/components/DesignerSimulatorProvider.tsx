import { useCallback, useMemo, useState, type PropsWithChildren } from 'react'
import { useTagValues } from '@/features/tags/hooks'
import {
  applyForcedValues,
  NO_SIMULATOR_VALUES,
  SimulatorOverridesContext,
  type ForcedTagValue,
  SimulatorStatusContext,
  SimulatorValuesContext,
  useBoundTagIds,
  type SimulatorStatus,
} from '../hooks/useSimulatorValues'

interface DesignerSimulatorProviderProps {
  projectId: string | undefined
  /** Simulation switched on (see `useDesignerSimulator`). */
  active: boolean
  /** Live values are only read for a stopped project. */
  projectStopped: boolean
}

/**
 * Reads the live values of the tags bound on the open screen and provides them
 * to `useSimulatorTagValues` / `useSimulatorStatus`. The children are created by
 * the parent, so a pushed value only re-renders the components reading the
 * contexts, not the children in between.
 */
export function DesignerSimulatorProvider({
  projectId,
  active,
  projectStopped,
  children,
}: PropsWithChildren<DesignerSimulatorProviderProps>) {
  const tagIds = useBoundTagIds()
  const query = useTagValues(projectId, {
    mode: 'live',
    enabled: active && projectStopped,
    consumer: 'designer',
    tagIds,
  })
  const [forced, setForced] = useState<Record<string, ForcedTagValue>>({})
  const [forcedAt, setForcedAt] = useState(() => new Date().toISOString())
  const setValue = useCallback((tagId: string, value: ForcedTagValue | undefined) => {
    setForced((current) => {
      if (value === undefined) {
        if (!(tagId in current)) return current
        const next = { ...current }
        delete next[tagId]
        return next
      }
      return { ...current, [tagId]: value }
    })
    setForcedAt(new Date().toISOString())
  }, [])
  const clear = useCallback(() => setForced({}), [])
  const overrides = useMemo(() => ({ values: forced, setValue, clear }), [clear, forced, setValue])
  const liveValues = active ? (query.data?.values ?? NO_SIMULATOR_VALUES) : NO_SIMULATOR_VALUES
  const tagValues = useMemo(
    () => (active ? applyForcedValues(liveValues, forced, forcedAt) : NO_SIMULATOR_VALUES),
    [active, forced, forcedAt, liveValues],
  )
  // isLoading (no data yet) instead of isFetching, which flips twice per poll.
  const status: SimulatorStatus = !active
    ? 'idle'
    : query.isError || Boolean(query.data?.errors.length)
      ? 'error'
      : query.isLoading
        ? 'loading'
        : 'connected'

  return (
    <SimulatorStatusContext.Provider value={status}>
      <SimulatorOverridesContext.Provider value={overrides}>
        <SimulatorValuesContext.Provider value={tagValues}>{children}</SimulatorValuesContext.Provider>
      </SimulatorOverridesContext.Provider>
    </SimulatorStatusContext.Provider>
  )
}
