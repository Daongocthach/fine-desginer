import { api, withQuery } from '@/services/api'
import type {
  Tag,
  TagBulkPayload,
  TagDeleteResult,
  TagListPage,
  TagListPageParams,
  TagListSummary,
  TagUsageFilter,
  TagPayload,
  TagUpdatePayload,
  TagValueConsumer,
  TagValueMode,
  TagValueSnapshotResponse,
  TagWritePayload,
  TagWriteResult,
} from '../types'

export function listProjectTags(projectId: string, signal?: AbortSignal) {
  return api.get<Tag[]>(`/projects/${encodeURIComponent(projectId)}/tags`, { signal })
}

/** Tag counts per connection of a project, optionally filtered by `q` and usage. */
export function getProjectTagSummary(
  projectId: string,
  q?: string,
  signal?: AbortSignal,
  usage?: TagUsageFilter,
) {
  return api.get<TagListSummary>(
    withQuery(`/projects/${encodeURIComponent(projectId)}/tags/summary`, { q, usage }),
    { signal },
  )
}

/** One page of a project's tags (list columns only), ordered by name. */
export function listProjectTagPage(projectId: string, params: TagListPageParams, signal?: AbortSignal) {
  const { q, usage, datasourceId, offset, limit } = params
  return api.get<TagListPage>(
    withQuery(`/projects/${encodeURIComponent(projectId)}/tags/page`, { q, usage, datasourceId, offset, limit }),
    { signal },
  )
}

export function createTag(payload: TagPayload) {
  return api.post<Tag>('/tags', payload)
}

export function createTags(payload: TagBulkPayload) {
  return api.post<Tag[]>('/tags/bulk', payload)
}

export function updateTag(id: string, payload: TagUpdatePayload) {
  return api.patch<Tag>(`/tags/${id}`, payload)
}

export function deleteTag(id: string) {
  return api.delete<TagDeleteResult>(`/tags/${id}`)
}

/**
 * Latest values of the given project tags; tags of other projects are ignored.
 * The server answers from its shared cache, which it refreshes for every tag
 * some client watches, so only the tags on screen are ever read.
 */
export function readTagValues(
  projectId: string,
  tagIds: readonly string[],
  mode: TagValueMode,
  consumer: TagValueConsumer,
  signal?: AbortSignal,
) {
  return api.post<TagValueSnapshotResponse>(`/projects/${projectId}/tag-values`, { tagIds, mode, consumer }, { signal })
}

/**
 * Writes a value to the PLC node of a writable tag (access WRITE or
 * READ_WRITE). The server converts it to the node data type.
 */
export function writeTagValue(projectId: string, payload: TagWritePayload) {
  return api.post<TagWriteResult>(`/projects/${encodeURIComponent(projectId)}/tag-values/write`, payload)
}
