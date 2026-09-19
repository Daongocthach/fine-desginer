import { httpClient } from './http-client'
import type { Tag, TagPayload, TagUpdatePayload } from '@/features/tags/tag.types'

export const tagsApi = {
  /** The server filters by project when supported; the UI also filters nested project metadata. */
  list: (projectId?: string) =>
    httpClient<Tag[]>(projectId ? `/tags?projectId=${encodeURIComponent(projectId)}` : '/tags'),
  get: (id: string) => httpClient<Tag>(`/tags/${id}`),
  create: (payload: TagPayload) => httpClient<Tag>('/tags', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: TagUpdatePayload) =>
    httpClient<Tag>(`/tags/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: string) => httpClient<Tag>(`/tags/${id}`, { method: 'DELETE' }),
}
