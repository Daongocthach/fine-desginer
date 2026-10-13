import { createContext, useContext, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { RuntimeCredential } from '@/features/runtime/types/runtime.types'
import {
  acknowledgeAlarms,
  acknowledgeRuntimeAlarms,
  getProjectMonitoring,
  getRuntimeTagHistory,
  getTagHistory,
  getTagMonitoring,
  listAlarms,
  listRuntimeAlarms,
  saveTagMonitoring,
} from '../services/monitoring.service'
import type {
  AlarmEventsQuery,
  MonitoringSource,
  TagAlarmDefinition,
  TagHistoryQuery,
  TagHistoryResponse,
} from '../types/monitoring.types'

export const monitoringKeys = {
  all: ['monitoring'] as const,
  overview: (projectId: string) => ['monitoring', 'overview', projectId] as const,
  tag: (projectId: string, tagId: string) => ['monitoring', 'tag', projectId, tagId] as const,
  alarms: (source: string, projectId: string, query: AlarmEventsQuery) =>
    ['monitoring', 'alarms', source, projectId, query] as const,
  history: (source: string, projectId: string, query: TagHistoryQuery) =>
    ['monitoring', 'history', source, projectId, query] as const,
}

/** Design canvas: no data; widgets show their samples. */
export const DESIGNER_MONITORING_SOURCE: MonitoringSource = { key: 'designer' }

/** Preview of the saved design: the designer API. */
export const PREVIEW_MONITORING_SOURCE: MonitoringSource = {
  key: 'preview',
  alarms: listAlarms,
  acknowledge: acknowledgeAlarms,
  history: getTagHistory,
}

/** Runtime page: the runtime API with the viewer's credential. */
export function runtimeMonitoringSource(credential: RuntimeCredential, key: string): MonitoringSource {
  return {
    key: `runtime:${key}`,
    alarms: (projectId, query, signal) => listRuntimeAlarms(projectId, credential, query, signal),
    acknowledge: (projectId, eventIds) => acknowledgeRuntimeAlarms(projectId, credential, eventIds),
    history: (projectId, query, signal) => getRuntimeTagHistory(projectId, credential, query, signal),
  }
}

export const MonitoringSourceContext = createContext<MonitoringSource>(DESIGNER_MONITORING_SOURCE)

export function useMonitoringSource() {
  return useContext(MonitoringSourceContext)
}

/** Alarm events from the current source, refreshed every `refreshMs` (2 s by default). */
export function useAlarmEvents(projectId: string | undefined, query: AlarmEventsQuery, refreshMs = 2000) {
  const source = useMonitoringSource()
  const enabled = Boolean(source.alarms && projectId)
  return useQuery({
    queryKey: monitoringKeys.alarms(source.key, projectId ?? '', query),
    queryFn: ({ signal }) => source.alarms!(projectId!, query, signal),
    enabled,
    refetchInterval: enabled ? refreshMs : false,
    refetchIntervalInBackground: false,
    retry: 1,
  })
}

export function useAcknowledgeAlarms(projectId: string | undefined) {
  const source = useMonitoringSource()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (eventIds?: string[]) => {
      if (!source.acknowledge || !projectId) throw new Error('Alarms cannot be acknowledged here')
      return source.acknowledge(projectId, eventIds)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['monitoring', 'alarms'] }),
  })
}

/**
 * History of tags from the current source; nothing on the design canvas. Plain
 * state (not a query) so widgets also render where no QueryClient exists
 * (thumbnails, static previews).
 */
export function useTagHistory(projectId: string | undefined, query: TagHistoryQuery | null) {
  const source = useMonitoringSource()
  const key = query && projectId && source.history ? JSON.stringify([source.key, projectId, query]) : ''
  const [state, setState] = useState<{ key: string; data?: TagHistoryResponse; error?: unknown }>({ key: '' })
  useEffect(() => {
    if (!key || !source.history || !projectId || !query) return
    const controller = new AbortController()
    source
      .history(projectId, query, controller.signal)
      .then((data) => setState({ key, data }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ key, error })
      })
    return () => controller.abort()
    // `key` covers the source, project and query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key && key ? { data: state.data, error: state.error } : { data: undefined, error: undefined }
}

export function useProjectMonitoring(projectId?: string) {
  return useQuery({
    queryKey: monitoringKeys.overview(projectId ?? ''),
    queryFn: ({ signal }) => getProjectMonitoring(projectId!, signal),
    enabled: Boolean(projectId),
  })
}

export function useTagMonitoring(projectId?: string, tagId?: string) {
  return useQuery({
    queryKey: monitoringKeys.tag(projectId ?? '', tagId ?? ''),
    queryFn: ({ signal }) => getTagMonitoring(projectId!, tagId!, signal),
    enabled: Boolean(projectId && tagId),
  })
}

export function useSaveTagMonitoring(projectId?: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: {
      tagId: string
      historyEnabled: boolean
      historyDeadband: number
      alarms: TagAlarmDefinition[]
    }) => {
      const { tagId, ...body } = input
      return saveTagMonitoring(projectId!, tagId, body)
    },
    onSuccess: (_, input) => {
      void queryClient.invalidateQueries({ queryKey: monitoringKeys.overview(projectId ?? '') })
      void queryClient.invalidateQueries({ queryKey: monitoringKeys.tag(projectId ?? '', input.tagId) })
    },
  })
}
