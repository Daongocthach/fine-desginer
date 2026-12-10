import { useCallback, useMemo, useState, type PropsWithChildren } from 'react'
import { useTagValues } from '@/features/tags/hooks'
import { DESIGNER_TAG_LIST_DATA, TagListTableContext } from '@/features/widgets/hooks/useTagListTable'
import type { TagListTableData } from '@/features/widgets/types'
import { HtmlApiContext, HtmlFetchContext } from '@/features/project-code/script-host/html-api.context'
import { callProjectHttpApi, fetchProjectHttp } from '@/features/project-code/services/script-http-api.service'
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

  // Tag list tables are not bound to their tags: they read the page on screen
  // themselves, with the same rules as the bound tags above.
  const liveTagList = active && projectStopped
  const tagListData = useMemo<TagListTableData>(
    () =>
      liveTagList
        ? { ...DESIGNER_TAG_LIST_DATA, live: { enabled: true, consumer: 'designer' } }
        : DESIGNER_TAG_LIST_DATA,
    [liveTagList],
  )
  // HTML widgets read project data through the project's HTTP APIs (`fine.api`) while simulating.
  const htmlApi = useMemo(
    () =>
      active && projectId
        ? (name: string, vars?: Record<string, unknown>) => callProjectHttpApi(projectId, name, vars)
        : undefined,
    [active, projectId],
  )
  const htmlFetch = useMemo(
    () =>
      active && projectId
        ? (url: string, options?: Parameters<typeof fetchProjectHttp>[2]) => fetchProjectHttp(projectId, url, options)
        : undefined,
    [active, projectId],
  )

  return (
    <SimulatorStatusContext.Provider value={status}>
      <SimulatorOverridesContext.Provider value={overrides}>
        <TagListTableContext.Provider value={tagListData}>
          <SimulatorValuesContext.Provider value={tagValues}>
            <HtmlApiContext.Provider value={htmlApi}>
              <HtmlFetchContext.Provider value={htmlFetch}>{children}</HtmlFetchContext.Provider>
            </HtmlApiContext.Provider>
          </SimulatorValuesContext.Provider>
        </TagListTableContext.Provider>
      </SimulatorOverridesContext.Provider>
    </SimulatorStatusContext.Provider>
  )
}
