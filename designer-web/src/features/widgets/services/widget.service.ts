import { api, withQuery } from '@/services/api'
import type { DesignerWidget } from '../types'

/** Widgets of a screen as saved, texts in the project's default language. */
export function listScreenWidgets(screenId: string, signal?: AbortSignal) {
  return api.get<DesignerWidget[]>(withQuery('/widgets', { screenId }), { signal })
}
