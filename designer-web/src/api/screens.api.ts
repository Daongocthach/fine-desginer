import { httpClient } from './http-client'
import type { Screen, ScreenPayload } from '../features/screens/screen.types'
import type { DesignerWidget } from '../features/designer/designer.types'
import type { WidgetBindingType, WidgetConfig } from '../features/designer/designer.types'

export interface SaveScreenBindingPayload {
  id?: string
  tagId: string
  property: string
  bindingType?: WidgetBindingType
  transform?: WidgetConfig
  config?: WidgetConfig
  expression?: string
}

export interface SaveScreenActionPayload {
  id?: string
  event: string
  action?: string
  type?: string
  target?: string
  config?: WidgetConfig
}

export interface SaveScreenDesignPayload {
  editingLocale?: string
  /** Retained for compatibility; the server applies last-write-wins. */
  expectedVersion?: number
  screen?: Partial<ScreenPayload>
  widgets: Array<{
    id?: string
    name: string
    type: string
    parentWidgetId?: string | null
    position: {
      x: number
      y: number
      width: number
      height: number
      rotation: number
      zIndex: number
    }
    visible?: boolean
    locked?: boolean
    config?: Record<string, unknown>
    bindings?: SaveScreenBindingPayload[]
    actions?: SaveScreenActionPayload[]
  }>
}

export type SavedScreenDesign = Screen & { widgets: DesignerWidget[] }

export const screensApi = {
  list: (projectId?: string) => httpClient<Screen[]>(projectId ? `/screens?projectId=${projectId}` : '/screens'),
  listByProject: (projectId: string) => httpClient<Screen[]>(`/projects/${projectId}/screens`),
  get: (id: string) => httpClient<Screen>(`/screens/${id}`),
  create: (payload: ScreenPayload) => httpClient<Screen>('/screens', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: Partial<ScreenPayload>) =>
    httpClient<Screen>(`/screens/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  saveDesign: (id: string, payload: SaveScreenDesignPayload) =>
    httpClient<SavedScreenDesign>(`/screens/${id}/design`, { method: 'PUT', body: JSON.stringify(payload) }),
  uploadImage: (id: string, image: File) => {
    const body = new FormData()
    body.append('image', image)
    return httpClient<{ url: string }>(`/screens/${id}/assets/images`, { method: 'POST', body })
  },
  remove: (id: string) => httpClient<Screen>(`/screens/${id}`, { method: 'DELETE' }),
}
