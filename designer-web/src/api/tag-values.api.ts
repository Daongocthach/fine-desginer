import { httpClient } from './http-client'
import type { TagValueSnapshot, TagValueState } from '@/features/designer/binding-values'
import type { Datasource } from '@/features/datasources/datasource.types'

export type TagValueMode = 'simulator' | 'live'
export type TagValueConsumer = 'designer' | 'runtime'

export interface TagValueSnapshotResponse {
  values: TagValueSnapshot
  mode: TagValueMode
  timestamp: string
  errors: Array<{ datasourceId: string; message: string }>
}

interface DatasourceSnapshotResponse {
  datasourceId: string
  status: string
  supported: boolean
  timestamp: string
  message?: string
  values: Array<{ tagId: string; value: unknown; quality?: string; timestamp?: string }>
}

const matchesMode = (datasource: Datasource, mode: TagValueMode) => {
  const type = datasource.type.toUpperCase()
  return mode === 'simulator' ? type === 'SIMULATOR' : type === 'OPC_UA'
}

/**
 * Runtime value contract used by Designer preview. The simulator and gateway
 * adapters can expose the same response shape, so the renderer stays unaware
 * of the source of a value.
 */
export const tagValuesApi = {
  listProjectDatasources: (projectId: string) => httpClient<Datasource[]>(`/projects/${projectId}/datasources`),
  /** Reads only the project's own tags; connections without project tags are skipped. */
  snapshot: async (
    projectId: string,
    datasources: Datasource[],
    mode: TagValueMode,
    consumer: TagValueConsumer = 'designer',
  ): Promise<TagValueSnapshotResponse> => {
    const selected = datasources.filter(
      (datasource) => matchesMode(datasource, mode) && (datasource._count?.tags ?? 1) > 0,
    )
    const results = await Promise.allSettled(
      selected.map((datasource) =>
        httpClient<DatasourceSnapshotResponse>(
          `/projects/${projectId}/datasources/${datasource.id}/snapshot?consumer=${consumer}`,
        ).then((snapshot) => ({ datasource, snapshot })),
      ),
    )
    const values: TagValueSnapshot = {}
    const errors: TagValueSnapshotResponse['errors'] = []
    results.forEach((result, index) => {
      if (result.status === 'rejected') {
        errors.push({
          datasourceId: selected[index].id,
          message: result.reason instanceof Error ? result.reason.message : 'Không thể đọc datasource.',
        })
        return
      }
      const { datasource, snapshot } = result.value
      if (!snapshot.supported) {
        errors.push({ datasourceId: datasource.id, message: snapshot.message ?? 'Datasource chưa được hỗ trợ.' })
        return
      }
      snapshot.values.forEach((reading) => {
        const state: TagValueState = {
          value: reading.value,
          quality: reading.quality ?? 'UNKNOWN',
          timestamp: reading.timestamp ?? snapshot.timestamp,
          datasourceId: datasource.id,
        }
        values[reading.tagId] = state
      })
    })
    return { values, mode, timestamp: new Date().toISOString(), errors }
  },
}
