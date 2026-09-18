import { httpClient } from './http-client'
import type { Screen, ScreenPayload } from '../features/screens/screen.types'

export const screensApi = {
  list: (projectId?: string) => httpClient<Screen[]>(projectId ? `/screens?projectId=${projectId}` : '/screens'),
  listByProject: (projectId: string) => httpClient<Screen[]>(`/projects/${projectId}/screens`),
  get: (id: string) => httpClient<Screen>(`/screens/${id}`),
  create: (payload: ScreenPayload) => httpClient<Screen>('/screens', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: Partial<ScreenPayload>) =>
    httpClient<Screen>(`/screens/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: string) => httpClient<Screen>(`/screens/${id}`, { method: 'DELETE' }),
}
