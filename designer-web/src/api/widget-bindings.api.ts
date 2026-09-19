import { httpClient } from './http-client'
import type { DesignerTag, WidgetBinding, WidgetBindingType, WidgetConfig } from '@/features/designer/designer.types'

export interface WidgetBindingPayload {
  widgetId: string
  tagId: string
  property: string
  bindingType?: WidgetBindingType
  transform?: WidgetConfig
}

export type WidgetBindingResponse = WidgetBinding & { tag?: DesignerTag }

export const widgetBindingsApi = {
  list: () => httpClient<WidgetBindingResponse[]>('/widget-bindings'),
  get: (id: string) => httpClient<WidgetBindingResponse>(`/widget-bindings/${id}`),
  create: (payload: WidgetBindingPayload) =>
    httpClient<WidgetBindingResponse>('/widget-bindings', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: Partial<Omit<WidgetBindingPayload, 'widgetId'>>) =>
    httpClient<WidgetBindingResponse>(`/widget-bindings/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: string) => httpClient<WidgetBindingResponse>(`/widget-bindings/${id}`, { method: 'DELETE' }),
}
