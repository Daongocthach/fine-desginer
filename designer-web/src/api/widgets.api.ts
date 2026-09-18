import { createCrudApi } from './http-client'
import { httpClient } from './http-client'
import type { DesignerWidget } from '../features/designer/designer.types'

export const widgetsApi = {
  ...createCrudApi('/widgets'),
  listByScreen: (screenId: string) => httpClient<DesignerWidget[]>(`/widgets?screenId=${screenId}`),
}
