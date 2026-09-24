import { httpClient } from './http-client'
import type { Tag, TagBulkPayload, TagPayload, TagUpdatePayload } from '@/features/tags/tag.types'

export const tagsApi = {
  list: (projectId?: string) =>
    httpClient<Tag[]>(projectId ? `/projects/${encodeURIComponent(projectId)}/tags` : '/tags'),
  get: (id: string) => httpClient<Tag>(`/tags/${id}`),
  create: (payload: TagPayload) => httpClient<Tag>('/tags', { method: 'POST', body: JSON.stringify(payload) }),
  createBulk: (payload: TagBulkPayload) =>
    httpClient<Tag[]>('/tags/bulk', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: TagUpdatePayload) =>
    httpClient<Tag>(`/tags/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: string) => httpClient<Tag>(`/tags/${id}`, { method: 'DELETE' }),
}
