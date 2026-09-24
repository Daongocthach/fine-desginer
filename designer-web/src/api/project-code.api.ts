import { httpClient } from './http-client'
import type { CodeAsset, CodeInput } from '@/features/project-code/code.types'
const path = (projectId: string) => `/projects/${projectId}/code`
export const projectCodeApi = {
  list: (projectId: string) => httpClient<CodeAsset[]>(path(projectId)),
  create: (projectId: string, input: CodeInput) =>
    httpClient<CodeAsset>(path(projectId), { method: 'POST', body: JSON.stringify(input) }),
  update: (projectId: string, id: string, input: CodeInput & { revision: number }) =>
    httpClient<CodeAsset>(`${path(projectId)}/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
  remove: (projectId: string, id: string) =>
    httpClient<{ id: string }>(`${path(projectId)}/${id}`, { method: 'DELETE' }),
}
