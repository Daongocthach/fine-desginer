import { httpClient } from './http-client'
import type { TagValueSnapshot } from '@/features/designer/binding-values'
import type { Datasource } from '@/features/datasources/datasource.types'

export type TagValueMode = 'simulator' | 'live'

export interface TagValueSnapshotResponse {
  values: TagValueSnapshot
  mode?: TagValueMode
  timestamp?: string
}

/**
 * Runtime value contract used by Designer preview. The simulator and gateway
 * adapters can expose the same response shape, so the renderer stays unaware
 * of the source of a value.
 */
export const tagValuesApi = {
  snapshot: async (projectId: string, mode: TagValueMode = 'simulator'): Promise<TagValueSnapshotResponse> => {
    if (mode === 'live') return { values: {}, mode, timestamp: new Date().toISOString() }

    const datasources = await httpClient<Datasource[]>(`/projects/${projectId}/datasources`)
    const snapshots = await Promise.all(
      datasources
        .filter((datasource) => datasource.type.toUpperCase() === 'SIMULATOR')
        .map((datasource) =>
          httpClient<{
            values: Array<{ tagId: string; value: unknown }>
            timestamp?: string
          }>(`/datasources/${datasource.id}/snapshot`),
        ),
    )

    return {
      values: Object.fromEntries(
        snapshots.flatMap((snapshot) => snapshot.values.map((item) => [item.tagId, item.value])),
      ),
      mode,
      timestamp: new Date().toISOString(),
    }
  },
}
