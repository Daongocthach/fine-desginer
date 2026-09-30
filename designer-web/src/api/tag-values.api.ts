import { httpClient } from './http-client'
import type { TagValueSnapshot } from '@/features/designer/binding-values'
import type { Datasource } from '@/features/datasources/datasource.types'

export type TagValueMode = 'simulator' | 'live'
export type TagValueConsumer = 'designer' | 'runtime'

export interface TagValueSnapshotResponse {
  /** Latest reading per requested tag ID; tags without a reading are omitted. */
  values: TagValueSnapshot
  mode: TagValueMode
  timestamp: string
  /** Connections that could not be read (PLC offline, project state, ...). */
  errors: Array<{ datasourceId: string; message: string }>
}

/**
 * Runtime value contract used by Designer, Preview and Runtime. The server
 * answers from its shared Redis cache, which it refreshes for every tag that
 * some client is watching, so only the tags on screen are ever read.
 */
export const tagValuesApi = {
  listProjectDatasources: (projectId: string) => httpClient<Datasource[]>(`/projects/${projectId}/datasources`),
  /** Values of the given project tags; tags of other projects are ignored. */
  read: (projectId: string, tagIds: string[], mode: TagValueMode, consumer: TagValueConsumer = 'designer') =>
    httpClient<TagValueSnapshotResponse>(`/projects/${projectId}/tag-values`, {
      method: 'POST',
      body: JSON.stringify({ tagIds, mode, consumer }),
    }),
}
