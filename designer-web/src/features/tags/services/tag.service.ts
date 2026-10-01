import { api } from '@/services/api'
import type {
  Tag,
  TagBulkPayload,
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
  return api.delete<Tag>(`/tags/${id}`)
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
